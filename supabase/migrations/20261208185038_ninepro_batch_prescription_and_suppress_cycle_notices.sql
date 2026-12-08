SET lock_timeout='3s';
CREATE OR REPLACE FUNCTION public.fn_notify_coach_workout_adjusted()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_coach_user_id uuid;
  v_athlete_name text;
BEGIN
  IF current_setting('fitpro.suppress_workout_notice',true)='true' THEN RETURN NEW; END IF;
  IF NEW.changes_json IS DISTINCT FROM OLD.changes_json THEN
    SELECT a.coach_id, a.name INTO v_coach_user_id, v_athlete_name
    FROM public.athletes a
    WHERE a.id = NEW.athlete_id;

    IF v_coach_user_id IS NOT NULL THEN
      INSERT INTO public.notifications (
        user_id, type, event_type, title, message, related_table, related_id, action_url
      ) VALUES (
        v_coach_user_id, 'info', 'aluno_ajustou_treino',
        'Aluno ajustou o treino',
        COALESCE(v_athlete_name, 'Um aluno') || ' alterou o treino de ' || NEW.workout_date::text,
        'daily_workouts', NEW.id,
        '/smart-treino-builder?athlete_id=' || NEW.athlete_id::text
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
CREATE OR REPLACE FUNCTION public.fn_notify_workout_updated()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_user_id UUID;
BEGIN
  IF current_setting('fitpro.suppress_workout_notice',true)='true' THEN RETURN NEW; END IF;
  IF NEW.changes_json IS DISTINCT FROM OLD.changes_json THEN
    v_user_id := public.fn_get_user_id_for_athlete(NEW.athlete_id);
    IF v_user_id IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, type, event_type, title, message, related_table, related_id)
      VALUES (v_user_id, 'info', 'workout_updated', 'Treino atualizado', 'Seu professor fez um ajuste no treino de hoje', 'daily_workouts', NEW.id);
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
CREATE OR REPLACE FUNCTION public.fn_professor_publish_workout(p_athlete_id uuid, p_date date, p_title text, p_exercises jsonb, p_request_id uuid, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_day public.daily_workouts;v_item jsonb;v_order integer:=0;v_fingerprint text;v_receipt private.professor_delivery_receipts;v_result jsonb;v_target uuid;
BEGIN
 IF auth.uid() IS NULL OR (auth.jwt()->>'is_anonymous')::boolean IS DISTINCT FROM FALSE OR NOT private.fitpro_can_manage_athlete(p_athlete_id) THEN RAISE EXCEPTION 'athlete_access_denied' USING ERRCODE='42501';END IF;
 IF p_request_id IS NULL OR p_date IS NULL OR length(btrim(coalesce(p_title,''))) NOT BETWEEN 1 AND 120 OR jsonb_typeof(p_exercises) IS DISTINCT FROM 'array' OR jsonb_array_length(p_exercises) NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION 'invalid_prescription';END IF;
 v_fingerprint:=md5(jsonb_build_array(p_athlete_id,p_date,p_title,p_exercises,p_expected_updated_at)::text);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 SELECT * INTO v_receipt FROM private.professor_delivery_receipts WHERE request_id=p_request_id;
 IF FOUND THEN IF v_receipt.actor_id<>auth.uid() OR v_receipt.fingerprint<>v_fingerprint THEN RAISE EXCEPTION 'request_conflict';END IF;RETURN v_receipt.result||jsonb_build_object('already_published',true);END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_athlete_id::text||p_date::text,0));
 IF EXISTS(SELECT 1 FROM public.workout_executions WHERE athlete_id=p_athlete_id AND workout_date=p_date AND status IN('started','in_progress','paused','completed','skipped')) THEN RAISE EXCEPTION 'workout_already_started' USING ERRCODE='55000';END IF;
 SELECT * INTO v_day FROM public.daily_workouts WHERE athlete_id=p_athlete_id AND workout_date=p_date ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
 IF FOUND AND (p_expected_updated_at IS NULL OR coalesce(v_day.updated_at,v_day.created_at) IS DISTINCT FROM p_expected_updated_at) THEN RAISE EXCEPTION 'prescription_changed_reload' USING ERRCODE='40001';END IF;
 FOR v_item IN SELECT * FROM jsonb_array_elements(p_exercises) LOOP
  IF NOT EXISTS(SELECT 1 FROM public.exercises WHERE id=(v_item->>'exercise_id')::uuid) OR (v_item->>'sets')::integer NOT BETWEEN 1 AND 10 OR nullif(btrim(v_item->>'reps_range'),'') IS NULL OR length(v_item->>'reps_range')>60 OR (v_item->>'rest_seconds')::integer NOT BETWEEN 0 AND 600 OR NOT(v_item ?& ARRAY['exercise_id','sets','reps_range','rest_seconds']) THEN RAISE EXCEPTION 'invalid_exercise';END IF;
 END LOOP;
 IF v_day.id IS NULL THEN
  INSERT INTO public.daily_workouts(athlete_id,workout_date,day_number,day_name,focus_muscles,workout_type,override_locked,updated_at) VALUES(p_athlete_id,p_date,extract(isodow FROM p_date),btrim(p_title),ARRAY(SELECT DISTINCT unnest(e.target_muscles) FROM public.exercises e WHERE e.id IN (SELECT (item->>'exercise_id')::uuid FROM jsonb_array_elements(p_exercises) item)),'hypertrophy',true,now()) RETURNING * INTO v_day;
 ELSE
  INSERT INTO public.student_prescription_versions(athlete_id,daily_workout_id,author_id,request_id,snapshot)
  VALUES(p_athlete_id,v_day.id,auth.uid(),gen_random_uuid(),jsonb_build_object('source','baseline_before_edit','captured_by',auth.uid(),'title',v_day.day_name,'date',v_day.workout_date,'exercises',(SELECT coalesce(jsonb_agg(to_jsonb(w) ORDER BY w.exercise_order),'[]'::jsonb) FROM public.workout_exercises w WHERE w.daily_workout_id=v_day.id)));
  DELETE FROM public.workout_exercises WHERE daily_workout_id=v_day.id;
  UPDATE public.daily_workouts SET day_name=btrim(p_title),override_locked=true,updated_at=now() WHERE id=v_day.id RETURNING * INTO v_day;
 END IF;
 INSERT INTO public.workout_exercises(daily_workout_id,exercise_id,exercise_order,sets,reps_range,rest_seconds,notes,override_locked)
 SELECT v_day.id,(item->>'exercise_id')::uuid,ordinality::integer,(item->>'sets')::integer,item->>'reps_range',(item->>'rest_seconds')::integer,left(item->>'notes',1000),true
 FROM jsonb_array_elements(p_exercises) WITH ORDINALITY AS items(item,ordinality);
 UPDATE public.daily_workouts SET changes_json=jsonb_build_object('source','professor_review','exercises',(SELECT jsonb_agg(jsonb_build_object('exercise_id',w.exercise_id,'sets',w.sets,'reps',w.reps_range,'rest_seconds',w.rest_seconds,'name',e.name,'order',w.exercise_order) ORDER BY w.exercise_order) FROM public.workout_exercises w JOIN public.exercises e ON e.id=w.exercise_id WHERE w.daily_workout_id=v_day.id)) WHERE id=v_day.id;
 INSERT INTO public.student_prescription_versions(athlete_id,daily_workout_id,author_id,request_id,snapshot) VALUES(p_athlete_id,v_day.id,auth.uid(),p_request_id,jsonb_build_object('title',p_title,'date',p_date,'exercises',p_exercises));
 SELECT coalesce(a.user_id,(SELECT user_id FROM public.athlete_auth_link WHERE athlete_id=a.id ORDER BY created_at LIMIT 1)) INTO v_target FROM public.athletes a WHERE a.id=p_athlete_id;
 IF v_target IS NOT NULL AND current_setting('fitpro.suppress_workout_notice',true) IS DISTINCT FROM 'true' THEN INSERT INTO public.notifications(user_id,title,message,type,action_url,related_id,related_table) VALUES(v_target,'Treino publicado','Seu profissional publicou o treino de '||p_date::text||'.','info','/9fit/train?tab=semana&date='||p_date::text,v_day.id,'daily_workouts');END IF;
 v_result:=jsonb_build_object('saved',true,'daily_workout_id',v_day.id,'athlete_id',p_athlete_id,'date',p_date,'updated_at',v_day.updated_at,'already_published',false);
 INSERT INTO private.professor_delivery_receipts VALUES(p_request_id,auth.uid(),p_athlete_id,v_fingerprint,v_result,now());
 RETURN v_result;
END $function$;
