BEGIN;

-- Activate the calibrated rule version immediately; historical decisions stay intact.
INSERT INTO public.readiness_rule_sets(version, apply_after, active)
VALUES ('sync-v3-2026-12', now(), false);

INSERT INTO public.readiness_rules(rule_set_version, question, answer_value, volume_pct, rpe_delta, rest_delta_s, warmup_add_min, gate_level, reason_key, copy_variants)
SELECT 'sync-v3-2026-12', q, a, v, r, d, w, g, q||'_'||a,
       CASE q WHEN 'pain' THEN '["Seu relato de desconforto foi considerado. Se persistir, revise com seu profissional."]'::jsonb
       WHEN 'sleep' THEN '["Seu sono entrou na leitura de recuperação de hoje."]'::jsonb
       WHEN 'energy' THEN '["Sua energia atual entrou na leitura de hoje."]'::jsonb
       WHEN 'mood' THEN '["Seu estado emocional foi registrado como contexto, sem determinar sozinho o volume."]'::jsonb
       ELSE '["Sua motivação foi registrada como contexto de adesão, sem determinar sozinha o volume."]'::jsonb END
FROM (VALUES
 ('sleep',1,-12::numeric,-1::numeric,15,4,0),('sleep',2,-7,-0.5,10,3,0),('sleep',3,0,0,0,0,0),('sleep',4,0,0,0,0,0),('sleep',5,4,0,0,0,0),
 ('energy',1,-12,-1,0,3,0),('energy',2,-7,-0.5,0,0,0),('energy',3,0,0,0,0,0),('energy',4,3,0,0,0,0),('energy',5,6,0,0,0,0),
 ('mood',1,-2,0,0,0,0),('mood',2,-1,0,0,0,0),('mood',3,0,0,0,0,0),('mood',4,1,0,0,0,0),('mood',5,2,0,0,0,0),
 ('motivation',1,-3,0,0,0,0),('motivation',2,-1,0,0,0,0),('motivation',3,0,0,0,0,0),('motivation',4,1,0,0,0,0),('motivation',5,2,0,0,0,0),
 ('pain',1,-20,0,0,0,2),('pain',2,-10,0,0,0,1),('pain',3,-3,0,0,0,0),('pain',4,0,0,0,0,0),('pain',5,0,0,0,0,0)
) AS v(q,a,v,r,d,w,g);

INSERT INTO public.readiness_context_modifiers(signal_key, volume_pct, flags, rule_set_version) VALUES
 ('recent_high_rpe',-3,'["recent_high_rpe"]','sync-v3-2026-12'),
 ('three_high_rpe_days',-5,'["three_high_rpe_days"]','sync-v3-2026-12'),
 ('inactive_eight_days',-8,'["returning_to_training"]','sync-v3-2026-12'),
 ('three_days_declining',-3,'["declining_readiness"]','sync-v3-2026-12');

UPDATE public.readiness_rule_sets SET active=false WHERE active;
UPDATE public.readiness_rule_sets SET active=true, apply_after=now() WHERE version='sync-v3-2026-12';

CREATE OR REPLACE FUNCTION private.compute_readiness(p_athlete_id uuid, p_workout_id uuid DEFAULT NULL::uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 c public.daily_checkins; rules public.readiness_rule_sets; pref public.readiness_preferences; w public.daily_workouts;
 inputs jsonb; reasons jsonb; flags jsonb:='[]'; neg numeric:=0; pos numeric:=0; vol numeric:=0;
 rpe numeric:=0; rest_s int:=0; warm int:=0; gate int:=0; state text:='balanced'; last_day date; latest_rpe numeric;
 days_since_training integer; age_hours numeric; factor numeric:=1; samples int:=0; difference numeric; previous_scores int[]; capacity jsonb;
BEGIN
 SELECT * INTO rules FROM public.readiness_rule_sets WHERE active LIMIT 1;
 IF rules.version IS NULL THEN RETURN jsonb_build_object('status','rules_unavailable'); END IF;
 SELECT * INTO pref FROM public.readiness_preferences WHERE athlete_id=p_athlete_id AND enabled ORDER BY updated_at DESC LIMIT 1;
 IF pref.user_id IS NULL THEN RETURN jsonb_build_object('status','consent_required'); END IF;
 SELECT * INTO c FROM public.daily_checkins WHERE athlete_id=p_athlete_id AND checkin_date=(now() AT TIME ZONE 'America/Sao_Paulo')::date;
 IF c.id IS NULL OR c.sono NOT BETWEEN 1 AND 5 OR c.energia NOT BETWEEN 1 AND 5 OR c.humor NOT BETWEEN 1 AND 5 OR c.motivacao NOT BETWEEN 1 AND 5 OR c.dor NOT BETWEEN 1 AND 5 OR c.sono IS NULL OR c.energia IS NULL OR c.humor IS NULL OR c.motivacao IS NULL OR c.dor IS NULL THEN RETURN jsonb_build_object('status','checkin_required'); END IF;
 IF p_workout_id IS NOT NULL THEN SELECT * INTO w FROM public.daily_workouts WHERE id=p_workout_id AND athlete_id=p_athlete_id; END IF;
 inputs:=jsonb_build_object('sleep',c.sono,'energy',c.energia,'mood',c.humor,'motivation',c.motivacao,'pain',6-c.dor,'pain_location',c.dor_local,'alert_reported',c.alert_reported);
 WITH selected AS (SELECT r.* FROM public.readiness_rules r JOIN jsonb_each_text(inputs) i ON i.key=r.question AND i.value=r.answer_value::text WHERE r.rule_set_version=rules.version), ranked AS (SELECT *,row_number() OVER(ORDER BY abs(volume_pct) DESC,question) n FROM selected WHERE volume_pct<0)
 SELECT coalesce((SELECT sum(abs(volume_pct)*CASE n WHEN 1 THEN 1 WHEN 2 THEN .5 ELSE .25 END) FROM ranked),0),
        coalesce((SELECT sum(volume_pct) FROM selected WHERE volume_pct>0),0), coalesce((SELECT min(rpe_delta) FROM selected),0),
        coalesce((SELECT max(rest_delta_s) FROM selected),0),coalesce((SELECT max(warmup_add_min) FROM selected),0),coalesce((SELECT max(gate_level) FROM selected),0),
        coalesce((SELECT jsonb_agg(jsonb_build_object('signal',question,'answer',answer_value,'volume_pct',volume_pct,'reason',reason_key,'message',copy_variants->0) ORDER BY abs(volume_pct) DESC,question) FROM selected WHERE volume_pct<>0),'[]')
 INTO neg,pos,rpe,rest_s,warm,gate,reasons;
 vol:=CASE WHEN neg>0 THEN -neg ELSE pos END;
 age_hours:=extract(epoch FROM(now()-coalesce(c.updated_at,c.created_at)))/3600;
 IF age_hours>10 THEN flags:=flags||'["reconfirm_energy"]'; ELSIF age_hours>4 THEN flags:=flags||'["checkin_older_than_four_hours"]'; END IF;
 IF age_hours>4 AND vol>0 THEN vol:=0; END IF;
 SELECT e.workout_date,coalesce(e.avg_rpe,e.rpe) INTO last_day,latest_rpe FROM public.workout_executions e WHERE e.athlete_id=p_athlete_id AND e.status='completed' AND e.completion_valid ORDER BY e.workout_date DESC,e.created_at DESC LIMIT 1;
 days_since_training:=CASE WHEN last_day IS NULL THEN NULL ELSE greatest(0,(now() AT TIME ZONE 'America/Sao_Paulo')::date-last_day) END;
 inputs:=inputs||jsonb_build_object('last_completed_workout_date',last_day,'days_since_last_training',days_since_training);
 IF days_since_training IS NULL THEN
   -- No completed execution is missing evidence, not proof of inactivity.
   flags:=flags||'["training_history_unavailable"]';
   reasons:=reasons||jsonb_build_array(jsonb_build_object('signal','training_history_unavailable','volume_pct',0,'reason','training_history_unavailable','message','Não há registro recente de treino suficiente para medir o intervalo.')); 
 ELSIF days_since_training>=8 THEN
   vol:=least(vol,coalesce((SELECT volume_pct FROM public.readiness_context_modifiers WHERE signal_key='inactive_eight_days' AND rule_set_version=rules.version),-8)); flags:=flags||'["returning_to_training"]';
   reasons:=reasons||jsonb_build_array(jsonb_build_object('signal','returning_to_training','days_since_training',days_since_training,'volume_pct',-8,'reason','inactive_eight_days','message','Mais de sete dias sem treino registrado: retomada gradual sugerida.'));
 END IF;
 IF latest_rpe>=9 THEN vol:=vol+coalesce((SELECT volume_pct FROM public.readiness_context_modifiers WHERE signal_key='recent_high_rpe' AND rule_set_version=rules.version),-3);flags:=flags||'["recent_high_rpe"]'; reasons:=reasons||jsonb_build_array(jsonb_build_object('signal','recent_high_rpe','rpe',latest_rpe,'volume_pct',-3,'reason','recent_high_rpe','message','O esforço muito alto da última sessão foi considerado na recuperação.')); END IF;
 IF (SELECT count(DISTINCT e.workout_date) FROM public.workout_executions e WHERE e.athlete_id=p_athlete_id AND e.workout_date>=(now() AT TIME ZONE 'America/Sao_Paulo')::date-3 AND e.workout_date<(now() AT TIME ZONE 'America/Sao_Paulo')::date AND e.status='completed' AND e.completion_valid AND coalesce(e.avg_rpe,e.rpe)>=8)>=3 THEN vol:=vol+coalesce((SELECT volume_pct FROM public.readiness_context_modifiers WHERE signal_key='three_high_rpe_days' AND rule_set_version=rules.version),-5);flags:=flags||'["three_high_rpe_days"]'; reasons:=reasons||jsonb_build_array(jsonb_build_object('signal','three_high_rpe_days','volume_pct',-5,'reason','three_high_rpe_days','message','A concentração de sessões muito exigentes nos últimos dias foi considerada.')); END IF;
 SELECT array_agg(score ORDER BY dt DESC) INTO previous_scores FROM (SELECT d.checkin_date dt,private.fitpro_daily_readiness(p_athlete_id,d.checkin_date) score FROM public.daily_checkins d WHERE d.athlete_id=p_athlete_id AND d.checkin_date BETWEEN c.checkin_date-2 AND c.checkin_date ORDER BY d.checkin_date DESC LIMIT 3) t;
 IF cardinality(previous_scores)=3 AND previous_scores[1]<previous_scores[2] AND previous_scores[2]<previous_scores[3] THEN vol:=vol+coalesce((SELECT volume_pct FROM public.readiness_context_modifiers WHERE signal_key='three_days_declining' AND rule_set_version=rules.version),-3);flags:=flags||'["declining_readiness"]'; reasons:=reasons||jsonb_build_array(jsonb_build_object('signal','declining_readiness','volume_pct',-3,'reason','three_days_declining','message','A prontidão caiu por três dias consecutivos; a carga foi ajustada com cautela.')); END IF;
 IF cardinality(previous_scores)=3 AND (SELECT max(s) FROM unnest(previous_scores)s)<55 THEN flags:=flags||'["coach_review_trend"]'; END IF;
 IF (SELECT count(*) FROM public.daily_checkins d WHERE d.athlete_id=p_athlete_id AND d.checkin_date BETWEEN c.checkin_date-4 AND c.checkin_date AND d.sono=c.sono AND d.energia=c.energia AND d.humor=c.humor AND d.motivacao=c.motivacao AND d.dor=c.dor)>=5 THEN flags:=flags||'["confirm_repeated_answers"]';vol:=least(vol,0); END IF;
 IF c.sono>=4 AND c.energia<=2 THEN flags:=flags||'["reconfirm_energy"]'; END IF;
 IF pref.pdi_confirmed_at IS NOT NULL AND pref.pdi_snapshot IS NOT NULL THEN
  IF vol<0 THEN factor:=CASE pref.pdi_snapshot->>'recovery_rate' WHEN 'slow' THEN 1.25 WHEN 'fast' THEN .85 ELSE 1 END;
   IF coalesce((pref.pdi_snapshot->>'volume_tolerance')::numeric,5)<=3 THEN factor:=factor*1.2;flags:=flags||'["low_volume_tolerance"]'; END IF;
   vol:=vol*factor;
  END IF;
  IF c.dor>=3 AND pref.pdi_snapshot->'injury_zones'<>'[]'::jsonb THEN gate:=greatest(gate,1); END IF;
 ELSE flags:=flags||'["pdi_not_confirmed"]'; END IF;
 SELECT count(*),avg(coalesce(e.avg_rpe,e.rpe)-d.expected_rpe) INTO samples,difference FROM (SELECT DISTINCT ON(applied_workout_id) * FROM public.daily_readiness_decisions WHERE status='applied' AND athlete_id=p_athlete_id ORDER BY applied_workout_id,updated_at DESC) d JOIN public.workout_executions e ON e.daily_workout_id=d.applied_workout_id AND e.athlete_id=d.athlete_id WHERE d.athlete_id=p_athlete_id AND d.status='applied' AND e.status='completed' AND e.completion_valid AND coalesce(e.avg_rpe,e.rpe) BETWEEN 1 AND 10;
 IF samples>=10 AND vol<0 THEN factor:=greatest(.8,least(1.25,1+coalesce(difference,0)*.05));vol:=vol*factor;flags:=flags||'["individual_calibration"]'; END IF;
 IF vol>0 AND (days_since_training IS NULL OR c.sono<4 OR c.energia<4 OR c.dor>2 OR gate>0 OR coalesce((pref.pdi_snapshot->>'volume_tolerance')::numeric,5)<=3 OR flags ?| ARRAY['recent_high_rpe','three_high_rpe_days','declining_readiness','confirm_repeated_answers','reconfirm_energy'] OR lower(coalesce(w.workout_type,'')||' '||coalesce(w.day_name,''))~'(deload|teste|test|descarga|recuper)') THEN vol:=0;flags:=flags||'["increase_not_authorized"]'; END IF;
 vol:=greatest(-30,least(10,vol));
 IF c.sono<=2 AND c.energia<=2 THEN flags:=flags||'["no_failure_sets"]'; END IF;
 IF c.alert_reported THEN gate:=3;flags:=flags||'["training_alert_reported"]';vol:=least(vol,0); END IF;
 state:=CASE WHEN vol<=-10 OR c.motivacao=1 OR gate>0 THEN 'low' WHEN vol>=10 THEN 'power' ELSE 'balanced' END;
 IF state='low' THEN rpe:=least(rpe,-1); END IF;
 IF (SELECT count(DISTINCT d.checkin_date) FROM public.daily_checkins d WHERE d.athlete_id=p_athlete_id AND d.checkin_date BETWEEN c.checkin_date-2 AND c.checkin_date AND d.dor>=4)>=3 THEN gate:=greatest(gate,2);state:='low';flags:=flags||'["persistent_pain_review"]'; END IF;
 BEGIN capacity:=public.fn_athlete_capacity_core(p_athlete_id); EXCEPTION WHEN OTHERS THEN capacity:=null; END;
 IF capacity#>>'{weakest_pillar,key}' IN('core','cardio','mobilidade') AND (capacity#>>'{weakest_pillar,value}')::numeric<50 THEN inputs:=inputs||jsonb_build_object('capacity_pillar',capacity#>>'{weakest_pillar,key}','capacity_value',(capacity#>>'{weakest_pillar,value}')::numeric,'capacity_source',capacity#>>'{weakest_pillar,source}');flags:=flags||'["capacity_focus_review"]'; END IF;
 RETURN jsonb_build_object('status','ready','checkin_id',c.id,'date',c.checkin_date,'rule_set_version',rules.version,'apply_after',rules.apply_after,'mode',state,'volume_pct_total',vol,'rpe_cap_delta',rpe,'rest_delta_s',rest_s,'warmup_add_min',warm,'gate_level',gate,'flags',flags,'reasons',reasons,'inputs',inputs,'calibration_samples',samples);
END $$;

COMMIT;
