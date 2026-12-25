CREATE OR REPLACE FUNCTION public.fn_generate_plan_from_bank_model(p_athlete_id uuid, p_model_id text, p_coach_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_model RECORD;
  v_macros jsonb;
  v_mesos jsonb;
  v_new_plan_id uuid;
  v_has_structured boolean;
BEGIN
  IF auth.uid() IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
     OR private.fitpro_can_manage_athlete(p_athlete_id) IS NOT TRUE
     OR (p_coach_id IS NOT NULL AND p_coach_id <> auth.uid())
  THEN RAISE EXCEPTION 'coach_access_denied' USING ERRCODE='42501'; END IF;
  p_coach_id := auth.uid();
  SELECT * INTO v_model FROM periodization_models WHERE id = p_model_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Modelo % não encontrado no banco', p_model_id;
  END IF;

  IF jsonb_typeof(v_model.macrocycle) != 'array' OR jsonb_array_length(v_model.macrocycle) = 0 THEN
    RAISE EXCEPTION 'Modelo "%" ainda não tem macrociclos definidos no banco (conteúdo incompleto)', v_model.title;
  END IF;

  v_has_structured := v_model.detailed_mesocycles IS NOT NULL
    AND jsonb_typeof(v_model.detailed_mesocycles) = 'array'
    AND jsonb_array_length(v_model.detailed_mesocycles) > 0
    AND v_model.weekly_split IS NOT NULL AND v_model.weekly_split != '{}'::jsonb;

  IF v_has_structured THEN
    -- Caminho real: instancia a prescrição estruturada do modelo (séries, reps, RPE, %1RM)
    -- em vez de sintetizar valores genéricos por objetivo.
    SELECT jsonb_agg(jsonb_build_object(
             'name', v_model.macrocycle ->> (idx-1),
             'weeks', COALESCE((
               SELECT sum((m->>'semanas')::int) FROM jsonb_array_elements(v_model.detailed_mesocycles) m
               WHERE m->>'macrociclo_id' = 'macro_'||idx
             ), 4),
             'source', 'bank:' || p_model_id
           ) ORDER BY idx)
      INTO v_macros
    FROM generate_series(1, jsonb_array_length(v_model.macrocycle)) idx;

    SELECT jsonb_agg(jsonb_build_object(
             'name', m->>'nome',
             'phase', lower(v_model.goal),
             'weeks', (m->>'semanas')::int,
             'rpe_cap', m->>'rpe_alvo',
             'reps_range', m->>'faixa_reps',
             'sets_range', m->>'series_por_grupo_semana',
             'intensity_pct_1rm', m->>'intensidade_percent_1rm',
             'frequencia_semanal_por_grupo', m->>'frequencia_semanal_por_grupo',
             'metodo_principal', m->>'metodo_principal',
             'semana_deload', m->>'semana_deload',
             'macrociclo_id', m->>'macrociclo_id',
             'mes', m->>'mes'
           ) ORDER BY (m->>'mes')::int)
      INTO v_mesos
    FROM jsonb_array_elements(v_model.detailed_mesocycles) m;
  ELSE
    -- Fallback: modelo ainda sem prescrição estruturada revisada. Mantém o
    -- comportamento antigo (sintetiza por objetivo) até que o catálogo seja
    -- revisado e publicado — evita travar a atribuição, mas o plano gerado
    -- fica marcado como fallback em master_rules.origem.
    DECLARE
      v_total_weeks int; v_n_macros int; v_macro_name text; v_macro_weeks int;
      i int; j int;
      v_stage_names text[] := ARRAY['Estímulo','Progressão','Intensificação','Deload'];
      v_rpe_base numeric; v_reps_pattern jsonb;
    BEGIN
      v_total_weeks := CASE v_model.duration WHEN '3m' THEN 12 WHEN '6m' THEN 24 WHEN '12m' THEN 48 WHEN '18m' THEN 72 WHEN '24m' THEN 96 ELSE 24 END;
      v_n_macros := jsonb_array_length(v_model.macrocycle);
      v_reps_pattern := CASE lower(v_model.goal)
        WHEN 'performance' THEN '["15-20","10-12","6-8","10"]'::jsonb
        WHEN 'emagrecimento' THEN '["12-15","10-12","8-10","12"]'::jsonb
        ELSE '["10-12","8-10","6-8","10"]'::jsonb END;
      v_macros := '[]'::jsonb; v_mesos := '[]'::jsonb;
      FOR i IN 1..v_n_macros LOOP
        v_macro_name := v_model.macrocycle ->> (i-1);
        v_macro_weeks := GREATEST(v_total_weeks / v_n_macros, 4);
        v_rpe_base := LEAST(5 + i, 9);
        v_macros := v_macros || jsonb_build_array(jsonb_build_object('name', v_macro_name, 'weeks', v_macro_weeks, 'source', 'bank:' || p_model_id));
        FOR j IN 1..4 LOOP
          v_mesos := v_mesos || jsonb_build_array(jsonb_build_object(
            'name', v_macro_name || ' — ' || v_stage_names[j], 'phase', lower(v_model.goal),
            'weeks', GREATEST(v_macro_weeks / 4, 1),
            'rpe_cap', CASE WHEN j = 4 THEN GREATEST(v_rpe_base - 3, 5) ELSE LEAST(v_rpe_base + j - 1, 9) END,
            'reps_range', v_reps_pattern -> (j-1),
            'sets_range', CASE WHEN j = 4 THEN '2-3' ELSE '3-4' END
          ));
        END LOOP;
      END LOOP;
    END;
  END IF;

  UPDATE periodization_annual_plans
     SET status = 'archived', updated_at = now()
   WHERE athlete_id = p_athlete_id AND status = 'active';

  INSERT INTO periodization_annual_plans (
    athlete_id, coach_id, annual_goal, macrocycles, mesocycles, micro_rules,
    master_rules, selected_model_id, status, scores, dominant_profile
  ) VALUES (
    p_athlete_id, p_coach_id, v_model.goal, v_macros, v_mesos,
    CASE WHEN v_has_structured THEN jsonb_build_object('weekly_split', v_model.weekly_split, 'detailed_microcycle', v_model.detailed_microcycle, 'load_progression_rules', v_model.load_progression_rules) ELSE NULL END,
    jsonb_build_object('volume','moderate','intensity','moderate','recovery','auto','deload_every',4,
      'origem', CASE WHEN v_has_structured THEN 'banco_oficial_estruturado' ELSE 'banco_oficial_fallback_sintetico' END),
    v_model.title, 'active', jsonb_build_object(), jsonb_build_object('name', v_model.recommended_for)
  )
  RETURNING id INTO v_new_plan_id;

  PERFORM sync_fitpro_planejamento(p_athlete_id, 'banco_oficial');

  RETURN v_new_plan_id;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.fn_get_athlete_timeline(p_athlete_id uuid, p_limit integer DEFAULT 30)
 RETURNS TABLE(event_date date, event_type text, title text, detail jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
     OR NOT EXISTS (
       SELECT 1 FROM public.athletes a WHERE a.id=p_athlete_id AND
       (a.user_id=auth.uid() OR EXISTS (SELECT 1 FROM public.athlete_auth_link l
         WHERE l.athlete_id=a.id AND l.user_id=auth.uid()))
     ) THEN RAISE EXCEPTION 'athlete_access_denied' USING ERRCODE='42501'; END IF;

  RETURN QUERY

  SELECT
    au.data_avaliacao AS event_date,
    'assessment'::text AS event_type,
    'Avaliação Física'::text AS title,
    jsonb_build_object(
      'score_global', au.score_global,
      'origem', au.origem,
      'peso', au.peso,
      'gordura_corporal', au.gordura_corporal
    ) AS detail
  FROM public.avaliacoes_unificadas au
  WHERE au.athlete_id = p_athlete_id

  UNION ALL

  SELECT
    we.workout_date AS event_date,
    'workout'::text AS event_type,
    'Treino Concluído'::text AS title,
    jsonb_build_object(
      'total_volume_kg', we.total_volume_kg,
      'status', we.status
    ) AS detail
  FROM public.workout_executions we
  WHERE we.athlete_id = p_athlete_id AND we.status = 'completed'

  UNION ALL

  SELECT
    pr.data_pr AS event_date,
    'pr'::text AS event_type,
    ('Recorde: ' || pr.exercicio)::text AS title,
    jsonb_build_object(
      'valor', pr.valor,
      'unidade', pr.unidade,
      'exercicio', pr.exercicio
    ) AS detail
  FROM public.personal_records pr
  WHERE pr.athlete_id = p_athlete_id

  ORDER BY event_date DESC
  LIMIT p_limit;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.fn_registrar_peso_avulso(p_athlete_id uuid, p_peso numeric, p_data date DEFAULT CURRENT_DATE, p_gordura numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
     OR NOT EXISTS (
       SELECT 1 FROM public.athletes a WHERE a.id=p_athlete_id AND
       (a.user_id=auth.uid() OR EXISTS (SELECT 1 FROM public.athlete_auth_link l
         WHERE l.athlete_id=a.id AND l.user_id=auth.uid()))
     ) THEN RAISE EXCEPTION 'athlete_access_denied' USING ERRCODE='42501'; END IF;

  IF p_peso IS NULL OR p_peso <= 0 OR p_peso > 700 OR p_peso::text = 'NaN' THEN
    RAISE EXCEPTION 'Peso inválido';
  END IF;

  IF p_gordura IS NOT NULL AND (p_gordura < 0 OR p_gordura > 80 OR p_gordura::text = 'NaN') THEN RAISE EXCEPTION 'Percentual inválido'; END IF;
  IF p_data IS NULL OR p_data > CURRENT_DATE + 1 THEN RAISE EXCEPTION 'Data inválida'; END IF;
  INSERT INTO public.avaliacoes_unificadas (athlete_id, aluno_id, origem, data_avaliacao, peso, gordura_corporal)
  VALUES (p_athlete_id, NULL, 'peso_avulso', p_data, p_peso, p_gordura)
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$function$
;
DROP POLICY IF EXISTS "Public read avatars" ON storage.objects;
CREATE POLICY fitpro_avatar_owner_read ON storage.objects FOR SELECT TO authenticated
 USING (bucket_id='avatars' AND (storage.foldername(name))[1]=auth.uid()::text);

CREATE OR REPLACE FUNCTION private.fitpro_guard_self_booking() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF current_user NOT IN ('anon','authenticated') THEN RETURN NEW; END IF;
  IF auth.uid() IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
  THEN RAISE EXCEPTION 'account_required' USING ERRCODE='42501'; END IF;
  IF TG_OP='UPDATE' AND OLD.status='cancelled' AND NEW.status IS DISTINCT FROM OLD.status
  THEN RAISE EXCEPTION 'booking_closed' USING ERRCODE='42501'; END IF;
  IF TG_OP='UPDATE' AND NEW.class_id IS DISTINCT FROM OLD.class_id
  THEN RAISE EXCEPTION 'booking_class_locked' USING ERRCODE='42501'; END IF;
  IF private.fitpro_actor_role() IN ('admin','super_admin')
     OR (NEW.user_id IS DISTINCT FROM auth.uid() AND private.fitpro_actor_role() IN ('trainer','professor')
       AND EXISTS (SELECT FROM public.athletes a WHERE a.user_id=NEW.user_id AND a.coach_id=auth.uid()))
  THEN RETURN NEW; END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.user_id IS DISTINCT FROM auth.uid() OR NEW.status IS DISTINCT FROM 'confirmed'
       OR NEW.check_in_at IS NOT NULL OR NEW.cancelled_at IS NOT NULL
       OR NOT EXISTS (SELECT FROM public.gym_classes c WHERE c.id=NEW.class_id
         AND NEW.credits_used=coalesce(c.credits_required,1))
    THEN RAISE EXCEPTION 'invalid_booking' USING ERRCODE='42501'; END IF;
    NEW.user_email := public.current_user_email();
    NEW.booking_time := now();
  ELSE
    IF OLD.user_id IS DISTINCT FROM auth.uid() OR OLD.status IS DISTINCT FROM 'confirmed'
       OR NEW.status IS NULL OR NEW.status NOT IN ('confirmed','cancelled')
       OR (to_jsonb(NEW)-ARRAY['status','cancelled_at','cancellation_reason','check_in_at'])
         IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','cancelled_at','cancellation_reason','check_in_at'])
    THEN RAISE EXCEPTION 'invalid_booking_transition' USING ERRCODE='42501'; END IF;
    IF NEW.check_in_at IS DISTINCT FROM OLD.check_in_at THEN
      IF OLD.check_in_at IS NOT NULL OR NEW.status <> 'confirmed'
         OR NOT EXISTS (SELECT FROM public.gym_classes c WHERE c.id=OLD.class_id AND c.class_datetime BETWEEN now() AND now()+interval '24 hours')
      THEN RAISE EXCEPTION 'invalid_checkin' USING ERRCODE='42501'; END IF;
      NEW.check_in_at := now();
    END IF;
    NEW.cancelled_at := CASE WHEN NEW.status='cancelled' THEN now() END;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER fitpro_guard_self_booking BEFORE INSERT OR UPDATE ON public.class_bookings
FOR EACH ROW EXECUTE FUNCTION private.fitpro_guard_self_booking();

ALTER POLICY "Users can view own bookings" ON public.class_bookings USING (user_id=auth.uid());
ALTER POLICY "Users can insert own bookings" ON public.class_bookings WITH CHECK (user_id=auth.uid());
ALTER POLICY "Users can update own bookings" ON public.class_bookings USING (user_id=auth.uid()) WITH CHECK (user_id=auth.uid());
ALTER POLICY "Users can delete own bookings" ON public.class_bookings USING (user_id=auth.uid());
