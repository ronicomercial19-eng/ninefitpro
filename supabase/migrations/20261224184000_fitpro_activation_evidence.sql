REVOKE INSERT, UPDATE, DELETE ON public.athlete_activation FROM PUBLIC,anon,authenticated;
GRANT UPDATE(profile_reminder_dismissed) ON public.athlete_activation TO authenticated;
CREATE POLICY fitpro_share_requires_active ON public.share_events AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (user_id=auth.uid() AND private.fitpro_actor_role() IS NOT NULL);
CREATE OR REPLACE FUNCTION public.activation_advance(p_athlete_id uuid, p_step text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS TABLE(step text, ok boolean, activation_row jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_allowed boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
  SELECT EXISTS (SELECT 1 FROM public.athletes a WHERE a.id=p_athlete_id AND (a.user_id=auth.uid() OR a.coach_id=auth.uid())) OR EXISTS (SELECT 1 FROM public.athlete_auth_link l WHERE l.athlete_id=p_athlete_id AND l.user_id=auth.uid()) INTO v_allowed;
  IF NOT v_allowed OR private.fitpro_actor_role() IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean,false) THEN RAISE EXCEPTION 'athlete_access_denied'; END IF;
  INSERT INTO public.athlete_activation (athlete_id,activation_started_at) VALUES (p_athlete_id,now()) ON CONFLICT (athlete_id) DO NOTHING;
  IF p_step='assessment' THEN
    UPDATE public.athletes SET primary_goal=COALESCE(p_payload->>'goal',primary_goal),objetivo=COALESCE(p_payload->>'goal',objetivo),experience_level=COALESCE(p_payload->>'experience_level',experience_level),nivel=COALESCE(p_payload->>'experience_level',nivel),weekly_frequency=COALESCE((p_payload->>'weekly_frequency')::int4,weekly_frequency),sessions_per_week=COALESCE((p_payload->>'weekly_frequency')::int4,sessions_per_week),injuries_limitations=COALESCE(p_payload->>'restrictions',injuries_limitations) WHERE id=p_athlete_id;
    UPDATE public.athlete_activation SET assessment_done_at=now() WHERE athlete_id=p_athlete_id;
  ELSIF p_step='generation' THEN
    IF NOT EXISTS (SELECT 1 FROM public.daily_workouts d JOIN public.workout_exercises e ON e.daily_workout_id=d.id WHERE d.athlete_id=p_athlete_id AND d.workout_date=CURRENT_DATE) THEN RAISE EXCEPTION 'A prescrição precisa ser gerada antes de avançar'; END IF;

    UPDATE public.athlete_activation SET plan_generated_at=now() WHERE athlete_id=p_athlete_id;
  ELSIF p_step='execute' THEN
    UPDATE public.athlete_activation a SET first_workout_at=coalesce(a.first_workout_at,(
      SELECT min(w.completed_at) FROM public.workout_executions w WHERE w.athlete_id=p_athlete_id
      AND w.status='completed' AND w.completed_at <= now()
    )) WHERE a.athlete_id=p_athlete_id;
    IF NOT EXISTS(SELECT FROM public.athlete_activation WHERE athlete_id=p_athlete_id AND first_workout_at IS NOT NULL)
    THEN RAISE EXCEPTION 'completed_workout_required'; END IF;
  ELSIF p_step='consistency' THEN
    UPDATE public.athlete_activation SET consistency_days=(
      SELECT count(DISTINCT (event_at AT TIME ZONE 'America/Sao_Paulo')::date) FROM (
        SELECT completed_at AS event_at FROM public.workout_executions WHERE athlete_id=p_athlete_id AND status='completed'
        UNION ALL SELECT created_at FROM public.daily_checkins WHERE athlete_id=p_athlete_id
          AND sono IS NOT NULL AND energia IS NOT NULL AND humor IS NOT NULL AND motivacao IS NOT NULL AND dor IS NOT NULL
      ) days WHERE event_at<=now()
    ) WHERE athlete_id=p_athlete_id;
  ELSE RETURN QUERY SELECT p_step,false,'{}'::jsonb; RETURN; END IF;
  RETURN QUERY SELECT p_step,true,to_jsonb(a.*) FROM public.athlete_activation a WHERE a.athlete_id=p_athlete_id;
END; $function$;
CREATE OR REPLACE FUNCTION public.activation_finish(p_athlete_id uuid)
 RETURNS TABLE(fully_activated boolean, finished_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_user_id uuid; v_allowed boolean; v_activation public.athlete_activation%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
  SELECT EXISTS (SELECT 1 FROM public.athletes a WHERE a.id=p_athlete_id AND (a.user_id=auth.uid() OR a.coach_id=auth.uid())) OR EXISTS (SELECT 1 FROM public.athlete_auth_link l WHERE l.athlete_id=p_athlete_id AND l.user_id=auth.uid()) INTO v_allowed;
  IF NOT v_allowed OR private.fitpro_actor_role() IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean,false) THEN RAISE EXCEPTION 'athlete_access_denied'; END IF;
  SELECT * INTO v_activation FROM public.athlete_activation WHERE athlete_id=p_athlete_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'activation_not_started'; END IF;
  IF v_activation.assessment_done_at IS NULL OR v_activation.plan_generated_at IS NULL OR v_activation.first_workout_at IS NULL THEN RAISE EXCEPTION 'activation_prerequisites_incomplete'; END IF;
  IF NOT EXISTS(SELECT FROM public.workout_executions WHERE athlete_id=p_athlete_id AND status='completed' AND completed_at<=now())
     OR NOT EXISTS(SELECT FROM public.daily_workouts d JOIN public.workout_exercises e ON e.daily_workout_id=d.id WHERE d.athlete_id=p_athlete_id)
  THEN RAISE EXCEPTION 'activation_evidence_required'; END IF;
  UPDATE public.athlete_activation SET finished_at=COALESCE(athlete_activation.finished_at,now()),fully_activated=true WHERE athlete_id=p_athlete_id RETURNING * INTO v_activation;
  UPDATE public.athletes SET onboarding_completed_at=COALESCE(onboarding_completed_at,now()) WHERE id=p_athlete_id RETURNING user_id INTO v_user_id;
  -- Password confirmation belongs exclusively to complete_first_access.
  RETURN QUERY SELECT v_activation.fully_activated,v_activation.finished_at;
END; $function$;
