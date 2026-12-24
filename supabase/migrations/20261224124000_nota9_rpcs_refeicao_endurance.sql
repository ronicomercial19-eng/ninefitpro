-- Nota 9: RPCs que o front ja chama mas que nunca entraram em supabase/migrations.
-- As definicoes existiam apenas em supabase/migration-references/
-- (20261113170100_hub_confirm_meal.sql e 20261008131000_endurance_execution_contract.sql)
-- e sao promovidas aqui sem alteracao de assinatura nem de corpo.
-- Chamadores confirmados no front (main 629ed18):
--   src/components/9fit/HubQuickRecords.tsx  -> fn_hub_confirm_meal(p_id, p_plan, p_date, p_name)
--   src/components/9fit/WorkoutExecution.tsx -> fn_save_endurance_progress(p_execution_id,
--     p_duration_seconds, p_distance_m, p_actual_segments) e espera retorno { ok: true }
--   src/lib/workoutOffline.ts enfileira fn_save_endurance_progress p/ replay offline.
-- Idempotente: CREATE OR REPLACE, ADD COLUMN IF NOT EXISTS, ON CONFLICT DO NOTHING
-- (p_id estavel no front) e UPDATE por id com os mesmos valores no replay.
-- Dono/RLS: meal e SECURITY INVOKER (insert em master_registry sob RLS do proprio
-- usuario, atleta resolvido por fn_current_athlete_id e refeicao validada contra o
-- plano ativo em vw_fitpro_diet_context); endurance e SECURITY DEFINER com trava
-- athlete_id = fn_current_athlete_id() e status aberto. EXECUTE so p/ authenticated.

-- Dependencia de fn_save_endurance_progress: colunas do contrato de endurance que
-- tambem so existiam na referencia (0 ocorrencias em supabase/migrations).
ALTER TABLE public.workout_executions
  ADD COLUMN IF NOT EXISTS actual_distance_m numeric,
  ADD COLUMN IF NOT EXISTS actual_duration_seconds integer,
  ADD COLUMN IF NOT EXISTS actual_segments jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE OR REPLACE FUNCTION public.fn_hub_confirm_meal(p_id uuid, p_plan uuid, p_date date, p_name text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_athlete uuid := public.fn_current_athlete_id();
  v_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF v_user IS NULL OR v_athlete IS NULL OR coalesce(auth.jwt()->>'is_anonymous','false') = 'true' THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE = '42501';
  END IF;
  IF p_date IS DISTINCT FROM v_today OR NOT EXISTS (
    SELECT 1 FROM public.vw_fitpro_diet_context d
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(d.diet_data::jsonb->'meals') = 'array'
        THEN d.diet_data::jsonb->'meals' ELSE '[]'::jsonb END
    ) meal
    WHERE d.athlete_id = v_athlete AND d.diet_assignment_id = p_plan
      AND d.is_active AND d.start_date <= v_today AND (d.end_date IS NULL OR d.end_date >= v_today)
      AND meal->>'name' = p_name
  ) THEN
    RAISE EXCEPTION 'meal_not_in_active_plan' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.master_registry(id,user_id,event_type,source,payload)
  VALUES(p_id,v_user,'hub_quick_record','fitpro_hub_quick',
    jsonb_build_object('category','Nutrição','date',v_today,'label',p_name,
      'athlete_id',v_athlete,'plan_id',p_plan,'self_reported',true))
  ON CONFLICT DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.fn_hub_confirm_meal(uuid,uuid,date,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fn_hub_confirm_meal(uuid,uuid,date,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_save_endurance_progress(
 p_execution_id uuid, p_duration_seconds integer, p_distance_m numeric,
 p_actual_segments jsonb DEFAULT '[]'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_execution public.workout_executions%ROWTYPE; v_day public.daily_workouts%ROWTYPE;
BEGIN
  SELECT * INTO v_execution FROM public.workout_executions
   WHERE id=p_execution_id AND athlete_id=public.fn_current_athlete_id() AND status IN ('started','in_progress','paused') FOR UPDATE;
  IF v_execution.id IS NULL THEN RAISE EXCEPTION 'execution_access_denied' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_day FROM public.daily_workouts WHERE id=v_execution.daily_workout_id;
  IF v_day.id IS NULL OR jsonb_array_length(coalesce(v_day.prescription_segments,'[]'::jsonb))=0
    THEN RAISE EXCEPTION 'endurance_prescription_unavailable' USING ERRCODE='55000'; END IF;
  IF p_duration_seconds IS NULL OR p_duration_seconds<0 OR p_duration_seconds>86400
     OR p_distance_m IS NULL OR p_distance_m<0 OR p_distance_m>1000000
     OR jsonb_typeof(p_actual_segments) IS DISTINCT FROM 'array'
    THEN RAISE EXCEPTION 'invalid_endurance_result' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_actual_segments) s
    WHERE jsonb_typeof(s.value)<>'object' OR s.value ? 'reps' OR s.value ? 'sets')
    THEN RAISE EXCEPTION 'invalid_endurance_segment_units' USING ERRCODE='22023'; END IF;
  UPDATE public.workout_executions SET actual_duration_seconds=p_duration_seconds, actual_distance_m=p_distance_m, actual_segments=p_actual_segments
    WHERE id=p_execution_id;
  RETURN jsonb_build_object('ok',true,'execution_id',p_execution_id);
END $$;
REVOKE ALL ON FUNCTION public.fn_save_endurance_progress(uuid,integer,numeric,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fn_save_endurance_progress(uuid,integer,numeric,jsonb) TO authenticated;
