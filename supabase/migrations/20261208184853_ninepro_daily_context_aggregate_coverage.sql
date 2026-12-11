SET lock_timeout='3s';
CREATE OR REPLACE FUNCTION public.fn_get_daily_context()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid(); v_id uuid := public.fn_current_athlete_id();
  v_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date; v_c public.daily_checkins;
  v_meals integer := 0; v_water integer := 0; v_done boolean := false; v_started boolean := false; v_scheduled boolean := false; v_rest boolean := false; v_review integer;
  v_readiness numeric := null; v_coverage numeric := 0; v_dimensions jsonb := '{}'::jsonb; v_complete boolean := false; v_safe boolean := false; v_streak integer := 0; v_settings public.user_context_settings; v_declared jsonb; v_observed jsonb; v_hours jsonb;
BEGIN
  IF v_uid IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean, false) THEN RAISE EXCEPTION 'authentication_required' USING ERRCODE = '42501'; END IF;
  IF v_id IS NULL THEN RETURN jsonb_build_object('version', 3, 'status', 'no_athlete_profile', 'date', v_today); END IF;
  SELECT * INTO v_settings FROM public.user_context_settings WHERE user_id=v_uid;
  SELECT coalesce(jsonb_object_agg(e.key,e.value),'{}'::jsonb) INTO v_declared
  FROM public.user_parameters p CROSS JOIN LATERAL jsonb_each(to_jsonb(p)) e
  WHERE p.user_id=v_uid AND e.value<>'null'::jsonb AND e.key=ANY(coalesce(v_settings.declared_keys,'{}'::text[]));
  SELECT coalesce(jsonb_agg(t ORDER BY samples DESC,training_window),'[]'::jsonb) INTO v_hours FROM (
    SELECT CASE WHEN extract(hour FROM started_at AT TIME ZONE 'America/Sao_Paulo')<12 THEN 'morning'
      WHEN extract(hour FROM started_at AT TIME ZONE 'America/Sao_Paulo')<18 THEN 'afternoon' ELSE 'night' END training_window,count(*) samples
    from public.workout_executions where completion_valid and athlete_id=v_id AND status='completed' AND started_at IS NOT NULL AND workout_date BETWEEN v_today-29 AND v_today GROUP BY 1
  ) t;
  WITH active_days AS (
    SELECT checkin_date d FROM public.daily_checkins WHERE athlete_id=v_id AND sono BETWEEN 1 AND 5 AND energia BETWEEN 1 AND 5 AND humor BETWEEN 1 AND 5 AND motivacao BETWEEN 1 AND 5 AND dor BETWEEN 1 AND 5
    UNION SELECT workout_date from public.workout_executions where completion_valid and athlete_id=v_id AND status='completed'
    UNION SELECT date FROM public.nutrition_logs WHERE athlete_id=v_id
    UNION SELECT log_date FROM public.hydration_logs WHERE athlete_id=v_id
    UNION SELECT review_date FROM public.athlete_day_reviews WHERE athlete_id=v_id AND rating IS NOT NULL
  ) SELECT jsonb_build_object('source','durable_records','window_days',30,
    'active_days_30d',(SELECT count(*) FROM active_days WHERE d BETWEEN v_today-29 AND v_today),
    'completed_workouts_30d',(SELECT count(*) from public.workout_executions where completion_valid and athlete_id=v_id AND status='completed' AND workout_date BETWEEN v_today-29 AND v_today),
    'nutrition_days_30d',(SELECT count(DISTINCT date) FROM public.nutrition_logs WHERE athlete_id=v_id AND date BETWEEN v_today-29 AND v_today),
    'hydration_days_30d',(SELECT count(DISTINCT log_date) FROM public.hydration_logs WHERE athlete_id=v_id AND log_date BETWEEN v_today-29 AND v_today),
    'review_days_30d',(SELECT count(*) FROM public.athlete_day_reviews WHERE athlete_id=v_id AND rating IS NOT NULL AND review_date BETWEEN v_today-29 AND v_today),
    'training_windows',v_hours) INTO v_observed;
  SELECT * INTO v_c FROM public.daily_checkins WHERE athlete_id = v_id AND checkin_date = v_today;
  v_complete := coalesce(v_c.sono BETWEEN 1 AND 5 AND v_c.energia BETWEEN 1 AND 5 AND v_c.humor BETWEEN 1 AND 5 AND v_c.motivacao BETWEEN 1 AND 5 AND v_c.dor BETWEEN 1 AND 5,false);
  IF v_complete THEN v_readiness := round(((v_c.sono - 1) * 30 + (v_c.energia - 1) * 30 + ((6 - v_c.dor) - 1) * 20 + (v_c.humor - 1) * 10 + (v_c.motivacao - 1) * 10) / 4.0); END IF;
  SELECT count(*) INTO v_meals FROM public.nutrition_logs WHERE athlete_id = v_id AND date = v_today;
  SELECT coalesce(sum(amount_ml), 0) INTO v_water FROM public.hydration_logs WHERE athlete_id = v_id AND log_date = v_today;
  SELECT exists(SELECT 1 from public.workout_executions where completion_valid and athlete_id=v_id AND workout_date=v_today AND status='completed'), exists(SELECT 1 from public.workout_executions where athlete_id=v_id AND workout_date=v_today AND status IN ('in_progress','paused','started')) INTO v_done, v_started;
  SELECT exists(SELECT 1 FROM public.daily_workouts WHERE athlete_id=v_id AND workout_date=v_today AND coalesce(workout_type,'') NOT IN ('rest','recovery','descanso')), exists(SELECT 1 FROM public.daily_workouts WHERE athlete_id=v_id AND workout_date=v_today AND workout_type IN ('rest','recovery','descanso')) INTO v_scheduled, v_rest;
  SELECT rating INTO v_review FROM public.athlete_day_reviews WHERE athlete_id=v_id AND review_date=v_today;
  v_rest := v_rest OR exists(SELECT 1 FROM public.athlete_day_reviews WHERE athlete_id=v_id AND review_date=v_today AND training_choice='rest');
  v_safe := coalesce(v_c.dor >= 3, false) OR nullif(btrim(v_c.dor_local), '') IS NOT NULL;
  v_safe := v_safe OR coalesce(jsonb_array_length(v_declared->'injury_zones'),0)>0 OR exists(SELECT 1 FROM public.pain_reports WHERE athlete_id=v_id AND coalesce(status,'pending') NOT IN ('resolved','dismissed') AND created_at>=now()-interval '24 hours');
  SELECT jsonb_build_object(
    'treino',(SELECT round(count(DISTINCT workout_date)*100.0/7) FROM public.workout_executions WHERE athlete_id=v_id AND workout_date BETWEEN v_today-6 AND v_today AND status='completed' AND completion_valid),
    'nutri',(SELECT round(count(DISTINCT date)*100.0/7) FROM public.nutrition_logs WHERE athlete_id=v_id AND date BETWEEN v_today-6 AND v_today),
    'sono',(SELECT round(count(DISTINCT checkin_date)*100.0/7) FROM public.daily_checkins WHERE athlete_id=v_id AND checkin_date BETWEEN v_today-6 AND v_today AND sono BETWEEN 1 AND 5),
    'hidr',(SELECT round(count(DISTINCT log_date)*100.0/7) FROM public.hydration_logs WHERE athlete_id=v_id AND log_date BETWEEN v_today-6 AND v_today),
    'calibracao',(SELECT round(count(DISTINCT checkin_date)*100.0/7) FROM public.daily_checkins WHERE athlete_id=v_id AND checkin_date BETWEEN v_today-6 AND v_today AND sono BETWEEN 1 AND 5 AND energia BETWEEN 1 AND 5 AND humor BETWEEN 1 AND 5 AND motivacao BETWEEN 1 AND 5 AND dor BETWEEN 1 AND 5)
  ) INTO v_dimensions;
  SELECT round(avg(value::numeric)) INTO v_coverage FROM jsonb_each_text(v_dimensions);
  WITH days AS (
    SELECT DISTINCT checkin_date d FROM public.daily_checkins WHERE athlete_id=v_id AND checkin_date<=v_today
      AND sono BETWEEN 1 AND 5 AND energia BETWEEN 1 AND 5 AND humor BETWEEN 1 AND 5 AND motivacao BETWEEN 1 AND 5 AND dor BETWEEN 1 AND 5
  ), anchor AS (SELECT max(d) d FROM days WHERE d>=v_today-1), numbered AS (
    SELECT days.d,row_number() OVER(ORDER BY days.d DESC)::integer n FROM days WHERE days.d<=(SELECT d FROM anchor)
  ) SELECT count(*) INTO v_streak FROM numbered WHERE numbered.d=(SELECT d FROM anchor)-numbered.n+1;
  RETURN jsonb_build_object(
    'version',3,'status','available','date',v_today,'generated_at',now(),
    'profile',jsonb_build_object(
      'complete',exists(select 1 from public.user_context_settings s join public.user_parameters u on u.user_id=s.user_id where s.user_id=v_uid and s.pdi_completed_at is not null and s.declared_keys @> ARRAY['goal','recovery_rate','volume_tolerance','peak_window','stress_sensitivity','discomfort_tolerance','time_horizon','injury_zones','dietary_restrictions']),
      'completed_at',(select s.pdi_completed_at from public.user_context_settings s where s.user_id=v_uid),
      'declared',v_declared,
      'preferences',coalesce((select s.preferences from public.user_context_settings s where s.user_id=v_uid),'{}'::jsonb),
      'observed',v_observed,
      'inferred',jsonb_build_object('training_window',CASE WHEN coalesce((v_hours->0->>'samples')::integer,0)>=5 THEN v_hours->0->>'training_window' END,'source','workout_started_at','requires_confirmation',true)
    ),
    'calibration',jsonb_build_object('complete',v_complete,'sleep',v_c.sono,'energy',v_c.energia,'mood',v_c.humor,'motivation',v_c.motivacao,'pain',v_c.dor,'pain_location',v_c.dor_local,'observed_at',v_c.created_at),
    'safety',jsonb_build_object('review_required',v_safe,'reason',CASE WHEN v_safe THEN 'pain_reported' END,'is_medical_clearance',false),
    'today',jsonb_build_object('workout_completed',v_done,'workout_in_progress',v_started,'workout_scheduled',v_scheduled,'rest_day',v_rest,'meals',v_meals,'water_ml',v_water,'review',v_review),
    'sync',jsonb_build_object('value',v_readiness,'readiness',v_readiness,'status',CASE WHEN v_complete THEN 'available' ELSE 'not_collected' END,'confidence',CASE WHEN v_complete THEN 'self_report_complete' ELSE 'insufficient_daily_signals' END,'record_coverage',v_coverage,'coverage_dimensions',v_dimensions,'formula','SYNC diário: sono 30% + energia 30% + dor invertida 20% + humor 10% + motivação 10%. Cobertura de 7 dias é exibida separadamente e não altera o SYNC.','parameters',jsonb_build_object('scale','1-5','required_signals',5,'business_timezone','America/Sao_Paulo','window','dia local atual'),'source','daily_checkins/durable_records','is_medical_clearance',false),
    'streak',v_streak);
END;
$function$

