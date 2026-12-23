-- 8.2: professor marca sessão prescrita como concluída (289 prescritas / 0 concluídas).
-- Sessão presencial nunca voltava pelo Train e não havia botão no Core.
-- Proveniência explícita: sem inventar duração/séries, sem mensagem ao aluno
-- (notificação/XP suprimidos para confirmação do professor), escrita só via RPC.

ALTER TABLE public.workout_executions
  ADD COLUMN IF NOT EXISTS professor_confirmed_by uuid,
  ADD COLUMN IF NOT EXISTS professor_confirmed_at timestamptz;

-- Validade: registro do aluno continua exigindo >=5min + série concluída;
-- confirmação do professor é atestado com proveniência e também conta.
CREATE OR REPLACE FUNCTION private.fitpro_completion_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_seconds numeric; v_sets boolean;
BEGIN
 IF NEW.professor_confirmed_by IS NOT NULL THEN
  IF auth.uid() IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
     OR NOT coalesce(private.fitpro_can_manage_athlete(NEW.athlete_id),false)
     OR NEW.professor_confirmed_by IS DISTINCT FROM auth.uid() THEN
   RAISE EXCEPTION 'professor_confirmation_required' USING ERRCODE='42501';
  END IF;
 END IF;
 IF NEW.status='completed' AND NEW.professor_confirmed_by IS NOT NULL THEN
  NEW.completion_valid:=true;
  NEW.completion_validation_reason:=NULL;
 ELSIF NEW.status='completed' THEN
  v_seconds:=extract(epoch FROM (NEW.completed_at-NEW.started_at));
  SELECT EXISTS(SELECT 1 FROM public.workout_exercise_sets s WHERE s.execution_id=NEW.id AND s.completed IS TRUE) INTO v_sets;
  NEW.completion_valid:=coalesce(v_seconds>=300,false) AND v_sets;
  NEW.completion_validation_reason:=CASE WHEN NOT v_sets THEN 'no_completed_set' WHEN coalesce(v_seconds,0)<300 THEN 'duration_under_5_minutes' ELSE NULL END;
 ELSE NEW.completion_valid:=false; NEW.completion_validation_reason:=NULL; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.fitpro_completion_guard() FROM PUBLIC,anon,authenticated;

-- Confirmação do professor não dispara mensagem/XP/missão para o aluno:
-- é registro de presença, não evento do Train. Patch idempotente por âncora.
DO $patch$
DECLARE r record; v_def text;
BEGIN
 FOR r IN SELECT oid FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN
  ('trg_activation_day7','trg_workout_xp_and_score','fn_award_xp_on_workout_completion',
   'fn_core_os_workout_completed','trg_loop_emit_workout','fn_notify_workout_completed','fn_on_workout_completed') LOOP
  v_def:=pg_get_functiondef(r.oid);
  IF position('professor_confirmed_by IS NOT NULL' IN v_def)=0 THEN
   v_def:=regexp_replace(v_def,'(BEGIN)([[:space:]])',
     E'\\1\n IF NEW.professor_confirmed_by IS NOT NULL THEN RETURN NEW; END IF;\n\\2','i');
   EXECUTE v_def;
  END IF;
 END LOOP;
END $patch$;

-- Leitura do professor das execuções do aluno sob sua gestão (RLS).
DROP POLICY IF EXISTS fitpro_workout_executions_coach_select ON public.workout_executions;
CREATE POLICY fitpro_workout_executions_coach_select ON public.workout_executions
  FOR SELECT TO authenticated
  USING ((SELECT (auth.jwt()->>'is_anonymous')::boolean) IS FALSE
         AND private.fitpro_can_manage_athlete(athlete_id));

CREATE OR REPLACE FUNCTION public.fn_professor_mark_session_completed(p_daily_workout_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_day public.daily_workouts;
  v_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_exec public.workout_executions;
BEGIN
  IF v_uid IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean,false) THEN
    RAISE EXCEPTION 'professor_required' USING ERRCODE='42501';
  END IF;
  SELECT * INTO v_day FROM public.daily_workouts WHERE id=p_daily_workout_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'session_not_found' USING ERRCODE='P0002'; END IF;
  IF NOT private.fitpro_can_manage_athlete(v_day.athlete_id) THEN
    RAISE EXCEPTION 'athlete_access_denied' USING ERRCODE='42501';
  END IF;
  IF coalesce(v_day.workout_type,'') IN ('rest','recovery','descanso') THEN
    RAISE EXCEPTION 'rest_day_not_completable' USING ERRCODE='22023';
  END IF;
  IF v_day.workout_date > v_today THEN
    RAISE EXCEPTION 'future_session_not_completable' USING ERRCODE='22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.workout_exercises WHERE daily_workout_id=v_day.id) THEN
    RAISE EXCEPTION 'session_without_exercises' USING ERRCODE='22023';
  END IF;

  -- Idempotente: conclusão válida já registrada (aluno ou professor) não duplica.
  SELECT * INTO v_exec FROM public.workout_executions
   WHERE athlete_id=v_day.athlete_id AND workout_date=v_day.workout_date
     AND status='completed' AND completion_valid
   ORDER BY created_at LIMIT 1 FOR UPDATE;
  IF FOUND THEN
    RETURN jsonb_build_object('saved',true,'already_completed',true,
      'execution_id',v_exec.id,'athlete_id',v_day.athlete_id,'workout_date',v_day.workout_date);
  END IF;

  -- Reaproveita execução existente da data (em andamento/pulada/inválida).
  SELECT * INTO v_exec FROM public.workout_executions
   WHERE athlete_id=v_day.athlete_id AND workout_date=v_day.workout_date
   ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF FOUND THEN
    UPDATE public.workout_executions SET
      status='completed', daily_workout_id=v_day.id,
      completed_at=coalesce(completed_at,
        least(now(), (v_day.workout_date + time '12:00') AT TIME ZONE 'America/Sao_Paulo')),
      professor_confirmed_by=v_uid, professor_confirmed_at=now(),
      notes=concat_ws(E'\n', nullif(notes,''), '[professor_confirmed] Conclusão confirmada pelo professor no Nine Core.')
     WHERE id=v_exec.id RETURNING * INTO v_exec;
  ELSE
    INSERT INTO public.workout_executions
      (athlete_id, daily_workout_id, workout_date, status, started_at, completed_at,
       duration_minutes, avg_rpe, phase_name, professor_confirmed_by, professor_confirmed_at, notes)
    VALUES
      (v_day.athlete_id, v_day.id, v_day.workout_date, 'completed', NULL,
       least(now(), (v_day.workout_date + time '12:00') AT TIME ZONE 'America/Sao_Paulo'),
       NULL, NULL, v_day.day_name, v_uid, now(),
       '[professor_confirmed] Conclusão confirmada pelo professor no Nine Core.')
    RETURNING * INTO v_exec;
  END IF;

  RETURN jsonb_build_object('saved',true,'already_completed',false,
    'execution_id',v_exec.id,'athlete_id',v_day.athlete_id,'workout_date',v_day.workout_date,
    'completion_valid',v_exec.completion_valid);
END $$;
REVOKE ALL ON FUNCTION public.fn_professor_mark_session_completed(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fn_professor_mark_session_completed(uuid) TO authenticated;
