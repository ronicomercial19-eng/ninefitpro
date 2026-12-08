-- Publish a selected catalog schedule atomically through the canonical coach writer.
CREATE OR REPLACE FUNCTION public.fn_professor_assign_base_workouts(
  p_athlete_id uuid, p_request_id uuid, p_start date, p_window integer,
  p_plan_id uuid, p_plan_revision timestamptz, p_sessions jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  receipt private.professor_delivery_receipts;
  fingerprint text;
  plan public.periodization_annual_plans;
  item jsonb;
  source jsonb;
  current_record jsonb;
  session_date date;
  phase_index integer;
  publication jsonb;
  delivered jsonb := '[]'::jsonb;
  result jsonb;
  session_request uuid;
BEGIN
  IF auth.uid() IS NULL OR (auth.jwt()->>'is_anonymous')::boolean IS DISTINCT FROM FALSE
    OR private.fitpro_can_manage_athlete(p_athlete_id) IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'athlete_access_denied' USING ERRCODE = '42501';
  END IF;
  IF p_request_id IS NULL OR p_start IS NULL OR p_window IS NULL OR p_window NOT IN (7,30)
    OR p_plan_id IS NULL OR p_plan_revision IS NULL
    OR p_sessions IS NULL OR jsonb_typeof(p_sessions) <> 'array'
    OR jsonb_array_length(p_sessions) NOT BETWEEN 1 AND p_window
    OR octet_length(p_sessions::text) > 2000000 THEN
    RAISE EXCEPTION 'invalid_base_schedule';
  END IF;
  fingerprint := md5(jsonb_build_array('base_workout_batch',p_athlete_id,p_start,p_window,p_plan_id,p_plan_revision,p_sessions)::text);
  PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
  SELECT * INTO receipt FROM private.professor_delivery_receipts WHERE request_id=p_request_id;
  IF FOUND THEN
    IF receipt.actor_id <> auth.uid() OR receipt.fingerprint <> fingerprint THEN RAISE EXCEPTION 'request_conflict'; END IF;
    RETURN receipt.result || jsonb_build_object('already_published',true);
  END IF;
  IF p_start < (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN RAISE EXCEPTION 'schedule_requires_future_date'; END IF;
  SELECT * INTO plan FROM public.periodization_annual_plans
    WHERE id=p_plan_id AND athlete_id=p_athlete_id AND status='active' FOR SHARE;
  IF NOT FOUND OR plan.updated_at IS DISTINCT FROM p_plan_revision THEN RAISE EXCEPTION 'annual_plan_changed'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_sessions) s GROUP BY s->>'date' HAVING count(*)>1) THEN
    RAISE EXCEPTION 'duplicate_schedule_date';
  END IF;
  -- Date order also establishes a consistent lock order for overlapping batches.
  FOR item IN SELECT value FROM jsonb_array_elements(p_sessions) ORDER BY value->>'date' LOOP
    session_date := (item->>'date')::date;
    phase_index := (item->>'phase_index')::integer;
    IF session_date IS NULL OR session_date < p_start OR session_date >= p_start+p_window
      OR phase_index IS NULL OR phase_index NOT BETWEEN 0 AND 63
      OR jsonb_typeof(plan.mesocycles->phase_index) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'invalid_base_schedule_date_or_phase';
    END IF;
    source := item->'base_source';
    current_record := NULL;
    CASE source->>'kind'
      WHEN 'protocol' THEN SELECT to_jsonb(m) INTO current_record FROM public.smart_treino_protocols m WHERE m.id=source->>'id' FOR SHARE;
      WHEN 'workout' THEN SELECT to_jsonb(m) INTO current_record FROM public.workout_models m WHERE m.id=(source->>'id')::uuid FOR SHARE;
      WHEN 'template' THEN SELECT to_jsonb(m) INTO current_record FROM public.ninefit_template_library m WHERE m.id=(source->>'id')::uuid AND m.status='approved' FOR SHARE;
      ELSE RAISE EXCEPTION 'invalid_base_model';
    END CASE;
    IF source->>'kind' = 'template' AND current_record IS NOT NULL THEN
      current_record := (current_record-'source_html') || jsonb_build_object('source_html_sha256',
        encode(sha256(convert_to(coalesce(current_record->>'source_html',''),'UTF8')),'hex'));
    END IF;
    IF current_record IS NULL OR current_record IS DISTINCT FROM source->'record' THEN RAISE EXCEPTION 'base_model_changed'; END IF;
    -- The underlying writer serializes the same athlete/date and rejects existing
    -- sessions when expected_updated_at is null, including concurrent publication.
    session_request := md5('base-session:'||p_request_id::text||':'||session_date::text)::uuid;
    publication := public.fn_professor_publish_workout(p_athlete_id,session_date,item->>'title',item->'exercises',session_request,NULL);
    IF (publication->>'saved')::boolean IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'base_publication_not_confirmed'; END IF;
    UPDATE public.daily_workouts SET changes_json=coalesce(changes_json,'{}'::jsonb)||jsonb_build_object(
      'base_catalog',jsonb_build_object('kind',source->>'kind','id',source->>'id',
        'name',coalesce(current_record->>'name',current_record->>'protocol_name'),
        'plan_id',plan.id,'plan_revision',plan.updated_at,'phase_index',phase_index,'batch_id',p_request_id)
    ) WHERE id=(publication->>'daily_workout_id')::uuid AND athlete_id=p_athlete_id;
    delivered := delivered || jsonb_build_array(publication);
  END LOOP;
  result := jsonb_build_object('saved',true,'athlete_id',p_athlete_id,'count',jsonb_array_length(delivered),'sessions',delivered);
  INSERT INTO private.professor_delivery_receipts(request_id,actor_id,athlete_id,fingerprint,result)
    VALUES(p_request_id,auth.uid(),p_athlete_id,fingerprint,result);
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.fn_professor_assign_base_workouts(uuid,uuid,date,integer,uuid,timestamptz,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fn_professor_assign_base_workouts(uuid,uuid,date,integer,uuid,timestamptz,jsonb) TO authenticated;
