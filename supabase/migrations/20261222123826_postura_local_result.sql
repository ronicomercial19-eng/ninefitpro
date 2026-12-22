CREATE OR REPLACE FUNCTION public.fn_postura_save_local_result(p_scan_id uuid, p_result jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v public.postura_scans;
BEGIN
  IF auth.uid() IS NULL OR (auth.jwt()->>'is_anonymous')::boolean IS DISTINCT FROM false
     OR private.fitpro_actor_role() IS NULL
     THEN RAISE EXCEPTION 'authentication_required' USING ERRCODE='42501'; END IF;
  IF p_result IS NULL OR pg_column_size(p_result) > 32768
     OR p_result->>'status' IS DISTINCT FROM 'success'
     OR p_result->>'source' IS DISTINCT FROM 'local_client_fallback'
     OR jsonb_typeof(p_result->'macro_diagnosis') IS DISTINCT FROM 'string'
     OR btrim(p_result->>'macro_diagnosis') = ''
     OR jsonb_typeof(p_result->'score') IS DISTINCT FROM 'number'
     OR (p_result->>'score')::numeric NOT BETWEEN 0 AND 100
     OR jsonb_typeof(p_result->'segments') IS DISTINCT FROM 'object'
     OR EXISTS (SELECT 1 FROM unnest(ARRAY['cervical','shoulders','pelvis']) k
       WHERE jsonb_typeof(p_result->'segments'->k->'finding') IS DISTINCT FROM 'string')
     THEN RAISE EXCEPTION 'invalid_local_result'; END IF;
  SELECT * INTO v FROM public.postura_scans WHERE id = p_scan_id AND user_id = auth.uid()
    AND (athlete_id IS NULL OR private.fitpro_can_read_student(athlete_id)) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'scan_access_denied' USING ERRCODE='42501'; END IF;
  IF v.status = 'done' OR (v.result IS NOT NULL AND v.result <> '{}'::jsonb AND v.result->>'status' = 'success')
    THEN RETURN jsonb_build_object('saved',false,'reason','existing_result_preserved'); END IF;
  IF nullif(v.front_url,'') IS NULL OR nullif(v.back_url,'') IS NULL OR nullif(v.left_url,'') IS NULL OR nullif(v.right_url,'') IS NULL
    THEN RAISE EXCEPTION 'missing_photos'; END IF;
  UPDATE public.postura_scans SET status='done', result=p_result, updated_at=now() WHERE id=p_scan_id;
  RETURN jsonb_build_object('saved', true);
END $$;
REVOKE ALL ON FUNCTION public.fn_postura_save_local_result(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fn_postura_save_local_result(uuid,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
