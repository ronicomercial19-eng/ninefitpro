SET lock_timeout='3s';
CREATE OR REPLACE FUNCTION public.fn_professor_publish_cycle(p_athlete_id uuid, p_start date, p_weeks integer, p_title text, p_drafts jsonb, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_receipt private.professor_delivery_receipts;v_hash text;v_result jsonb;v_cycle uuid;v_item jsonb;v_draft public.student_workout_drafts;v_date date;v_target uuid;v_count integer:=0;v_old_notice text:=current_setting('fitpro.suppress_workout_notice',true);v_template jsonb:='[]'::jsonb;
BEGIN
 IF auth.uid() IS NULL OR (auth.jwt()->>'is_anonymous')::boolean IS DISTINCT FROM FALSE OR NOT private.fitpro_can_manage_athlete(p_athlete_id) THEN RAISE EXCEPTION 'athlete_access_denied' USING ERRCODE='42501';END IF;
 IF p_request_id IS NULL OR p_start IS NULL OR p_weeks IS NULL OR p_weeks NOT BETWEEN 1 AND 12 OR length(btrim(coalesce(p_title,''))) NOT BETWEEN 1 AND 120 OR jsonb_typeof(p_drafts) IS DISTINCT FROM 'array' OR jsonb_array_length(p_drafts) NOT BETWEEN 1 AND 7 THEN RAISE EXCEPTION 'invalid_cycle';END IF;
 v_hash:=md5(jsonb_build_array('cycle',p_athlete_id,p_start,p_weeks,p_title,p_drafts)::text);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 SELECT * INTO v_receipt FROM private.professor_delivery_receipts WHERE request_id=p_request_id;
 IF FOUND THEN IF v_receipt.actor_id<>auth.uid() OR v_receipt.fingerprint<>v_hash THEN RAISE EXCEPTION 'request_conflict';END IF;RETURN v_receipt.result;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('cycle:'||p_athlete_id::text,0));
 IF EXISTS(SELECT 1 FROM public.student_training_cycles WHERE athlete_id=p_athlete_id AND daterange(start_date,end_date+1,'[)')&&daterange(p_start,p_start+p_weeks*7,'[)')) THEN RAISE EXCEPTION 'cycle_overlap';END IF;
 IF (SELECT count(DISTINCT value->>'weekday') FROM jsonb_array_elements(p_drafts))<>jsonb_array_length(p_drafts) THEN RAISE EXCEPTION 'duplicate_weekday';END IF;
 FOR v_item IN SELECT * FROM jsonb_array_elements(p_drafts) LOOP
  SELECT * INTO v_draft FROM public.student_workout_drafts WHERE id=(v_item->>'draft_id')::uuid AND author_id=auth.uid() AND athlete_id=p_athlete_id AND workout_date BETWEEN p_start AND p_start+6 FOR SHARE;
  IF NOT FOUND OR v_draft.updated_at IS DISTINCT FROM (v_item->>'updated_at')::timestamptz OR extract(isodow FROM v_draft.workout_date)::integer<>(v_item->>'weekday')::integer THEN RAISE EXCEPTION 'draft_changed_reload' USING ERRCODE='40001';END IF;
  v_template:=v_template||jsonb_build_array(jsonb_build_object('weekday',extract(isodow FROM v_draft.workout_date),'title',v_draft.title,'exercises',v_draft.exercises));
 END LOOP;
 -- A cycle creates new prescriptions; existing days must be reviewed explicitly.
 -- Lock all target days in date order, matching the individual publication lock.
 FOR v_date IN SELECT generate_series(p_start,p_start+p_weeks*7-1,interval '1 day')::date LOOP
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(v_template) x WHERE (x->>'weekday')::integer=extract(isodow FROM v_date)::integer) THEN
   PERFORM pg_advisory_xact_lock(hashtextextended(p_athlete_id::text||v_date::text,0));
   IF EXISTS(SELECT 1 FROM public.daily_workouts WHERE athlete_id=p_athlete_id AND workout_date=v_date) THEN
    RAISE EXCEPTION 'cycle_dates_already_prescribed' USING ERRCODE='55000',HINT='Revise os treinos existentes ou escolha um período livre antes de publicar o ciclo.';
   END IF;
  END IF;
 END LOOP;
 INSERT INTO public.student_training_cycles(athlete_id,author_id,title,start_date,end_date,weeks,weekly_template,request_id) VALUES(p_athlete_id,auth.uid(),btrim(p_title),p_start,p_start+p_weeks*7-1,p_weeks,v_template,p_request_id) RETURNING id INTO v_cycle;
 PERFORM set_config('fitpro.suppress_workout_notice','true',true);
 FOR v_date IN SELECT generate_series(p_start,p_start+p_weeks*7-1,interval '1 day')::date LOOP
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_template) LOOP
   IF extract(isodow FROM v_date)::integer=(v_item->>'weekday')::integer THEN
    v_result:=public.fn_professor_publish_workout(p_athlete_id,v_date,v_item->>'title',v_item->'exercises',md5(p_request_id::text||v_date::text)::uuid,NULL);
    UPDATE public.daily_workouts SET student_cycle_id=v_cycle WHERE id=(v_result->>'daily_workout_id')::uuid;v_count:=v_count+1;
   END IF;
  END LOOP;
 END LOOP;
 PERFORM set_config('fitpro.suppress_workout_notice',coalesce(v_old_notice,'false'),true);
 SELECT coalesce(a.user_id,(SELECT user_id FROM public.athlete_auth_link WHERE athlete_id=a.id ORDER BY created_at LIMIT 1)) INTO v_target FROM public.athletes a WHERE a.id=p_athlete_id;
 IF v_target IS NOT NULL THEN INSERT INTO public.notifications(user_id,title,message,type,action_url,related_id,related_table) VALUES(v_target,'Novo ciclo de treino','Seu profissional publicou um ciclo de '||p_weeks::text||' semanas. Confira as sessões no planejamento.','info','/9fit/planejamento',v_cycle,'student_training_cycles');END IF;
 v_result:=jsonb_build_object('saved',true,'cycle_id',v_cycle,'sessions',v_count,'athlete_id',p_athlete_id);
 INSERT INTO private.professor_delivery_receipts VALUES(p_request_id,auth.uid(),p_athlete_id,v_hash,v_result,now());RETURN v_result;
END $function$

