CREATE OR REPLACE FUNCTION public.deliver_periodization_to_athlete(p_athlete_id uuid, p_coach_id uuid, p_plan_id uuid, p_model_id text, p_match integer DEFAULT 80, p_notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_assignment_id uuid;
  v_existing_id uuid;
  v_plan RECORD;
  v_goal text;
  v_macros jsonb;
  v_mesos jsonb;
  v_micro jsonb;
  v_output jsonb;
  v_phase text;
  v_cycle text;
  v_vol text;
  v_int text;
BEGIN
  IF coalesce(auth.role(),'') <> 'service_role' THEN
    IF public.fn_fitpro_can_prescribe(p_athlete_id) IS NOT TRUE OR
       (p_coach_id IS NOT NULL AND p_coach_id<>auth.uid())
    THEN RAISE EXCEPTION 'coach_access_denied' USING ERRCODE='42501'; END IF;
    p_coach_id := auth.uid();
  END IF;
  IF p_plan_id IS NOT NULL THEN
    PERFORM 1 FROM public.periodization_annual_plans
       WHERE id=p_plan_id AND athlete_id=p_athlete_id FOR UPDATE;
    IF NOT FOUND OR EXISTS (SELECT FROM public.athlete_periodizations
       WHERE annual_plan_id=p_plan_id AND athlete_id IS DISTINCT FROM p_athlete_id)
    THEN RAISE EXCEPTION 'invalid_plan_owner' USING ERRCODE='42501'; END IF;
  END IF;
  IF p_athlete_id IS NULL THEN
    RAISE EXCEPTION 'athlete_id is required';
  END IF;

  -- Garante plano ativo
  IF p_plan_id IS NOT NULL THEN
    UPDATE public.periodization_annual_plans
       SET status = 'active'
     WHERE id = p_plan_id AND athlete_id = p_athlete_id;
  END IF;

  -- Arquiva assignments in_progress conflitantes
  UPDATE public.athlete_periodizations
     SET status = 'archived'
   WHERE athlete_id = p_athlete_id
     AND status = 'in_progress'
     AND (annual_plan_id IS DISTINCT FROM p_plan_id);

  IF p_plan_id IS NOT NULL THEN
    SELECT id INTO v_existing_id
      FROM public.athlete_periodizations
     WHERE annual_plan_id = p_plan_id AND athlete_id = p_athlete_id
     LIMIT 1;
  END IF;

  IF v_existing_id IS NOT NULL THEN
    UPDATE public.athlete_periodizations
       SET periodization_model_id = COALESCE(p_model_id, periodization_model_id, 'auto-generated'),
           assigned_by = COALESCE(p_coach_id, assigned_by),
           match_percentage = COALESCE(p_match, match_percentage, 80),
           status = 'in_progress',
           notes = COALESCE(p_notes, notes),
           assigned_at = COALESCE(assigned_at, now())
     WHERE id = v_existing_id
     RETURNING id INTO v_assignment_id;
  ELSE
    INSERT INTO public.athlete_periodizations (
      athlete_id, periodization_model_id, assigned_by, annual_plan_id,
      match_percentage, status, notes, assigned_at
    ) VALUES (
      p_athlete_id,
      COALESCE(p_model_id, 'auto-generated'),
      p_coach_id,
      p_plan_id,
      COALESCE(p_match, 80),
      'in_progress',
      p_notes,
      now()
    )
    RETURNING id INTO v_assignment_id;
  END IF;

  -- Snapshot canônico no FitPro
  IF p_plan_id IS NOT NULL THEN
    SELECT annual_goal, macrocycles, mesocycles, micro_rules, output_json
      INTO v_plan
      FROM public.periodization_annual_plans
     WHERE id = p_plan_id AND athlete_id = p_athlete_id;

    v_goal   := COALESCE(v_plan.annual_goal, 'hipertrofia');
    v_macros := COALESCE(v_plan.macrocycles, '[]'::jsonb);
    v_mesos  := COALESCE(v_plan.mesocycles, '[]'::jsonb);
    v_micro  := COALESCE(v_plan.micro_rules, '{}'::jsonb);
    v_output := COALESCE(v_plan.output_json, '{}'::jsonb);

    v_phase := COALESCE(v_macros->0->>'name', 'Base');
    v_cycle := COALESCE(v_mesos->0->>'name', v_phase);
    v_vol   := COALESCE(v_macros->0->>'volume_level', 'moderado');
    v_int   := COALESCE(v_macros->0->>'intensity_level', 'moderada');

    INSERT INTO public.fitpro_smartperiodizer_periodizations (
      fitpro_student_id, fitpro_professor_id, smartperiodizer_periodization_id,
      goal, current_phase, current_cycle, cycle_week,
      volume_level, intensity_level, status, payload, updated_at
    ) VALUES (
      p_athlete_id, p_coach_id, p_plan_id::text,
      v_goal, v_phase, v_cycle, 1,
      v_vol, v_int, 'active', v_output, now()
    )
    ON CONFLICT (smartperiodizer_periodization_id) DO UPDATE SET
      fitpro_student_id   = EXCLUDED.fitpro_student_id,
      fitpro_professor_id = EXCLUDED.fitpro_professor_id,
      goal                = EXCLUDED.goal,
      current_phase       = EXCLUDED.current_phase,
      current_cycle       = EXCLUDED.current_cycle,
      volume_level        = EXCLUDED.volume_level,
      intensity_level     = EXCLUDED.intensity_level,
      status              = 'active',
      payload             = EXCLUDED.payload,
      updated_at          = now()
    WHERE fitpro_smartperiodizer_periodizations.fitpro_student_id = EXCLUDED.fitpro_student_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'invalid_snapshot_owner' USING ERRCODE='42501'; END IF;

    -- Evento canônico (não falha o salvar)
    BEGIN
      INSERT INTO public.fitpro_events (
        event_type, module, fitpro_student_id, fitpro_professor_id,
        entity_type, entity_id, payload
      ) VALUES (
        'periodization_created', 'SmartPeriodizer',
        p_athlete_id::text, p_coach_id::text,
        'periodization', p_plan_id::text, v_output
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'fitpro_events insert skipped: %', SQLERRM;
    END;
  END IF;

  RETURN v_assignment_id;
END;
$function$;
CREATE OR REPLACE FUNCTION public.fn_generate_waves_from_periodization(p_periodization_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_student_id uuid;
  v_onda jsonb;
  v_order int := 0;
  v_status text;
  v_has_current boolean := false;
BEGIN
  SELECT fitpro_student_id INTO v_student_id
  FROM fitpro_smartperiodizer_periodizations
  WHERE id = p_periodization_id;

  IF coalesce(auth.role(),'') <> 'service_role' AND current_setting('role',true) NOT IN ('postgres','none')
    AND public.fn_fitpro_can_prescribe(v_student_id) IS NOT TRUE
  THEN RAISE EXCEPTION 'coach_access_denied' USING ERRCODE='42501'; END IF;
  -- limpa ondas antigas dessa periodização (idempotente, permite regenerar)
  DELETE FROM fitpro_smartperiodizer_waves
  WHERE smartperiodizer_periodization_id = p_periodization_id;

  FOR v_onda IN
    SELECT jsonb_array_elements(payload->'ondas')
    FROM fitpro_smartperiodizer_periodizations
    WHERE id = p_periodization_id
  LOOP
    v_order := v_order + 1;

    -- respeita o status já gravado no payload (in_progress/pending/completed);
    -- só cai no fallback "primeira onda = current" se o payload não tiver status nenhum
    v_status := CASE
      WHEN v_onda->>'status' IN ('in_progress', 'current') THEN 'current'
      WHEN v_onda->>'status' = 'completed' THEN 'completed'
      WHEN v_onda->>'status' IS NOT NULL THEN 'upcoming'
      WHEN v_order = 1 THEN 'current'
      ELSE 'upcoming'
    END;

    IF v_status = 'current' THEN v_has_current := true; END IF;

    INSERT INTO fitpro_smartperiodizer_waves
      (smartperiodizer_periodization_id, fitpro_student_id, wave_order,
       wave_name, wave_label, focus, duration_weeks, status, started_at)
    VALUES (
      p_periodization_id, v_student_id, v_order,
      'Onda ' || v_order,
      COALESCE(v_onda->>'nome', 'Onda ' || v_order),
      v_onda->>'phase',
      (v_onda->>'weeks')::int,
      v_status,
      CASE WHEN v_status = 'current' THEN now() ELSE NULL END
    );
  END LOOP;

  -- se nenhuma onda tinha status utilizável e o loop rodou, garante que a primeira vira current
  IF v_order > 0 AND NOT v_has_current THEN
    UPDATE fitpro_smartperiodizer_waves
    SET status = 'current', started_at = now()
    WHERE smartperiodizer_periodization_id = p_periodization_id AND wave_order = 1;
  END IF;
END;
$function$;
CREATE OR REPLACE FUNCTION public.fn_publicar_treino_smartreino(p_athlete_id uuid, p_workout_date date, p_day_number integer, p_day_name text, p_focus_muscles text[], p_workout_type text, p_estimated_duration_minutes integer, p_exercises jsonb, p_source text DEFAULT 'smartreino'::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_daily_workout_id uuid;
  v_ex jsonb;
  v_count int := 0;
BEGIN
  IF coalesce(auth.role(),'') <> 'service_role' AND current_setting('role',true) NOT IN ('postgres','none')
    AND public.fn_fitpro_can_prescribe(p_athlete_id) IS NOT TRUE
  THEN RAISE EXCEPTION 'coach_access_denied' USING ERRCODE='42501'; END IF;
  PERFORM fitpro_internal.assert_athlete_access(p_athlete_id);
  PERFORM pg_advisory_xact_lock(hashtextextended(p_athlete_id::text || p_workout_date::text,0));
  PERFORM private.fitpro_require_current_access();
  IF p_workout_type='quick' THEN RAISE EXCEPTION 'Use o motor de treino rápido para preparar esta sessão.';END IF;
  IF p_workout_date IS NULL OR p_workout_date<(now() AT TIME ZONE 'America/Sao_Paulo')::date THEN RAISE EXCEPTION 'Escolha hoje ou uma data futura.';END IF;
  IF EXISTS (SELECT 1 FROM public.workout_executions WHERE athlete_id=p_athlete_id AND workout_date=p_workout_date AND (daily_workout_id IN(SELECT id FROM public.daily_workouts WHERE athlete_id=p_athlete_id AND workout_date=p_workout_date AND workout_type IS DISTINCT FROM 'quick') OR (daily_workout_id IS NULL AND phase_name IS DISTINCT FROM 'quick')) AND status IN ('started','in_progress','paused','completed','skipped')) THEN
    RAISE EXCEPTION 'workout_prescription_locked' USING ERRCODE='55000';
  END IF;
  IF p_athlete_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'athlete_id_required');
  END IF;

  IF p_exercises IS NULL OR jsonb_array_length(p_exercises) = 0 THEN
    RETURN json_build_object('success', false, 'error', 'no_exercises_provided');
  END IF;

  IF jsonb_typeof(p_exercises) IS DISTINCT FROM 'array' OR jsonb_array_length(p_exercises)>100 THEN RAISE EXCEPTION 'invalid_exercises';END IF;
  FOR v_ex IN SELECT * FROM jsonb_array_elements(p_exercises) LOOP
   IF jsonb_typeof(v_ex) IS DISTINCT FROM 'object' OR nullif(v_ex->>'exercise_id','') IS NULL
    OR nullif(v_ex->>'sets','') IS NULL OR (v_ex->>'sets')::int NOT BETWEEN 1 AND 10
    OR length(btrim(coalesce(v_ex->>'reps_range',''))) NOT BETWEEN 1 AND 40
    OR ((v_ex->>'reps_range') ~ '^[0-9]+$' AND (v_ex->>'reps_range')::numeric>=100)
    OR nullif(v_ex->>'rest_seconds','') IS NULL OR (v_ex->>'rest_seconds')::int NOT BETWEEN 0 AND 600
    OR NOT EXISTS(SELECT 1 FROM public.exercises WHERE id=(v_ex->>'exercise_id')::uuid)
   THEN RAISE EXCEPTION 'Revise exercícios, séries, doses com unidade e descansos antes de publicar.';END IF;
  END LOOP;
  IF EXISTS(SELECT 1 FROM public.daily_workouts WHERE athlete_id=p_athlete_id AND workout_date=p_workout_date AND workout_type IS DISTINCT FROM 'quick') THEN
   RAISE EXCEPTION 'Já existe uma sessão planejada nesta data. Use o ajuste explícito para revisar a prescrição salva.';
  END IF;

  -- Upsert em daily_workouts (idempotente por athlete_id + workout_date)
  SELECT id INTO v_daily_workout_id
  FROM public.daily_workouts
  WHERE athlete_id = p_athlete_id AND workout_date = p_workout_date AND workout_type IS DISTINCT FROM 'quick'
  LIMIT 1;

  IF v_daily_workout_id IS NULL THEN
    INSERT INTO public.daily_workouts (
      athlete_id, workout_date, day_number, day_name,
      focus_muscles, workout_type, estimated_duration_minutes
    ) VALUES (
      p_athlete_id, p_workout_date, p_day_number, p_day_name,
      COALESCE(p_focus_muscles, ARRAY[]::text[]), p_workout_type, p_estimated_duration_minutes
    )
    RETURNING id INTO v_daily_workout_id;
  ELSE
    UPDATE public.daily_workouts
    SET day_number = p_day_number,
        day_name = p_day_name,
        focus_muscles = COALESCE(p_focus_muscles, focus_muscles),
        workout_type = p_workout_type,
        estimated_duration_minutes = p_estimated_duration_minutes,
        updated_at = now()
    WHERE id = v_daily_workout_id;

    -- Limpa exercícios antigos deste daily_workout antes de regravar (republicação idempotente)
    DELETE FROM public.workout_exercises WHERE daily_workout_id = v_daily_workout_id;
  END IF;

  FOR v_ex IN SELECT * FROM jsonb_array_elements(p_exercises) LOOP
    INSERT INTO public.workout_exercises (
      daily_workout_id, exercise_id, exercise_order, sets, reps_range,
      rest_seconds, load_percentage, tempo, rpe_target, observations
    ) VALUES (
      v_daily_workout_id,
      (v_ex->>'exercise_id')::uuid,
      COALESCE((v_ex->>'exercise_order')::int, v_count+1),
      COALESCE((v_ex->>'sets')::int, 3),
      COALESCE(v_ex->>'reps_range', '8-12'),
      COALESCE((v_ex->>'rest_seconds')::int, 60),
      v_ex->>'load_percentage',
      v_ex->>'tempo',
      (v_ex->>'rpe_target')::int,
      CASE WHEN v_ex ? 'notes' AND (v_ex->>'notes') IS NOT NULL
           THEN jsonb_build_object('notes', v_ex->>'notes')
           ELSE NULL
      END
    );
    v_count := v_count + 1;
  END LOOP;

  -- Log de auditoria (reaproveita a tabela já existente, sem depender de chave/HTTP)
  INSERT INTO public.fitpro_delivery_log (
    athlete_id, workout_date, source, status, payload, result
  ) VALUES (
    p_athlete_id, p_workout_date, p_source, 'success',
    jsonb_build_object('method', 'direct_db_write', 'exercise_count', v_count),
    jsonb_build_object('daily_workout_id', v_daily_workout_id)
  );

  RETURN json_build_object(
    'success', true,
    'daily_workout_id', v_daily_workout_id,
    'exercise_count', v_count
  );
EXCEPTION WHEN insufficient_privilege THEN RAISE; WHEN OTHERS THEN
  INSERT INTO public.fitpro_delivery_log (
    athlete_id, workout_date, source, status, last_error, payload
  ) VALUES (
    p_athlete_id, p_workout_date, p_source, 'failed', SQLERRM,
    jsonb_build_object('method', 'direct_db_write')
  );
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$function$;
CREATE TABLE private.fitpro_first_password_event (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 changed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.fitpro_first_password_event ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.fitpro_first_password_event FROM PUBLIC,anon,authenticated;
CREATE FUNCTION private.fitpro_note_password_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NEW.is_anonymous IS NOT TRUE AND EXISTS(SELECT FROM public.profiles p WHERE p.user_id=NEW.id AND p.first_access_completed IS NOT TRUE) THEN
    INSERT INTO private.fitpro_first_password_event(user_id) VALUES(NEW.id)
      ON CONFLICT(user_id) DO UPDATE SET changed_at=now();
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.fitpro_note_password_event() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER fitpro_note_password_event AFTER UPDATE OF encrypted_password ON auth.users
FOR EACH ROW WHEN (NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password AND nullif(NEW.encrypted_password,'') IS NOT NULL)
EXECUTE FUNCTION private.fitpro_note_password_event();

CREATE OR REPLACE FUNCTION public.complete_first_access() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE caller uuid:=auth.uid();
BEGIN
  IF caller IS NULL OR private.fitpro_actor_role() IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
    THEN RAISE EXCEPTION 'active_account_required' USING ERRCODE='42501'; END IF;
  IF EXISTS(SELECT FROM public.profiles WHERE user_id=caller AND first_access_completed IS TRUE) THEN RETURN; END IF;
  DELETE FROM private.fitpro_first_password_event WHERE user_id=caller AND changed_at>now()-interval '1 hour';
  IF NOT FOUND THEN RAISE EXCEPTION 'password_change_required' USING ERRCODE='42501'; END IF;
  UPDATE public.profiles SET first_access_completed=true,updated_at=now() WHERE user_id=caller;
  UPDATE public.athletes SET password_changed=true,updated_at=now() WHERE user_id=caller;
END $$;
REVOKE ALL ON FUNCTION public.complete_first_access() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.complete_first_access() TO authenticated;
CREATE FUNCTION private.fitpro_protect_athlete_progress() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF current_user IN ('authenticated','anon') AND
   (OLD.password_changed IS DISTINCT FROM NEW.password_changed OR OLD.total_xp IS DISTINCT FROM NEW.total_xp
    OR OLD.level IS DISTINCT FROM NEW.level OR OLD.sync_score IS DISTINCT FROM NEW.sync_score OR OLD.xp_total IS DISTINCT FROM NEW.xp_total)
 THEN RAISE EXCEPTION 'server_managed_progress' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER fitpro_protect_athlete_progress BEFORE UPDATE ON public.athletes FOR EACH ROW EXECUTE FUNCTION private.fitpro_protect_athlete_progress();
