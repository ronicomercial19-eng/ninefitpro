BEGIN;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',a.coach_id,'role','authenticated','is_anonymous',false)::text,true)
FROM public.athletes a JOIN public.profiles p ON p.user_id=a.coach_id WHERE p.role::text IN('professor','trainer','admin','super_admin') AND p.is_active IS NOT FALSE LIMIT 1;
SET LOCAL ROLE authenticated;
DO $test$
DECLARE v_athlete uuid;v_exercises jsonb;v_draft public.student_workout_drafts;v_items jsonb;v_result jsonb;v_retry jsonb;v_request uuid:=gen_random_uuid();v_started timestamptz:=clock_timestamp();
BEGIN
 SELECT id INTO v_athlete FROM public.athletes WHERE coach_id=auth.uid() LIMIT 1;
 IF v_athlete IS NULL THEN RAISE EXCEPTION 'no_authorized_cycle_test_fixture'; END IF;
 SELECT jsonb_build_array(jsonb_build_object('exercise_id',e.id,'sets',3,'reps_range','8-12','rest_seconds',60)) INTO v_exercises FROM public.exercises e WHERE cardinality(e.target_muscles)>0 AND public.fitpro_matches_focus(ARRAY(SELECT jsonb_array_elements_text(e.muscle_groups)),e.target_muscles) LIMIT 1;
 IF v_exercises IS NULL THEN RAISE EXCEPTION 'no_valid_exercise_fixture'; END IF;
 INSERT INTO public.student_workout_drafts(author_id,athlete_id,workout_date,title,exercises) VALUES(auth.uid(),v_athlete,'2099-01-05','QA rollback cycle',v_exercises) RETURNING * INTO v_draft;
 v_items:=jsonb_build_array(jsonb_build_object('draft_id',v_draft.id,'weekday',extract(isodow from v_draft.workout_date)::integer,'updated_at',v_draft.updated_at));
 v_result:=public.fn_professor_publish_workout(v_athlete,'2099-01-05','Existing prescription',v_exercises,gen_random_uuid(),NULL);
 BEGIN
  PERFORM public.fn_professor_publish_cycle(v_athlete,'2099-01-05',2,'QA rollback cycle',v_items,v_request);
  RAISE EXCEPTION 'conflict_not_rejected';
 EXCEPTION WHEN SQLSTATE '55000' THEN
  IF SQLERRM<>'cycle_dates_already_prescribed' THEN RAISE; END IF;
 END;
 IF EXISTS(SELECT 1 FROM public.student_training_cycles WHERE request_id=v_request) THEN RAISE EXCEPTION 'partial_cycle_created'; END IF;
 PERFORM set_config('ninepro.audit_cycle_result',jsonb_build_object('conflict_rejected',true,'partial_cycle',false,'elapsed_ms',round(extract(epoch from clock_timestamp()-v_started)*1000))::text,true);
END $test$;
SELECT current_setting('ninepro.audit_cycle_result')::jsonb AS test_result;
ROLLBACK;

