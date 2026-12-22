CREATE OR REPLACE FUNCTION public.fn_postura_save_local_result(p_scan_id uuid, p_result jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v public.postura_scans;
BEGIN
  IF auth.uid() IS NULL OR (auth.jwt()->>'is_anonymous')::boolean IS DISTINCT FROM false
     THEN RAISE EXCEPTION 'authentication_required' USING ERRCODE='42501'; END IF;
  IF p_result->>'status' IS DISTINCT FROM 'success'
     OR p_result->>'source' IS DISTINCT FROM 'local_client_fallback'
     OR coalesce(p_result->>'macro_diagnosis','') = ''
     OR NOT (p_result->'segments' ?& ARRAY['cervical','shoulders','pelvis'])
     THEN RAISE EXCEPTION 'invalid_local_result'; END IF;
  SELECT * INTO v FROM public.postura_scans WHERE id = p_scan_id FOR UPDATE;
  IF NOT FOUND OR NOT (v.user_id = auth.uid()
       OR (v.athlete_id IS NOT NULL AND private.fitpro_can_read_student(v.athlete_id)))
     THEN RAISE EXCEPTION 'scan_access_denied' USING ERRCODE='42501'; END IF;
  IF v.status = 'done' AND coalesce(v.result->>'source','') <> 'local_client_fallback'
     THEN RETURN jsonb_build_object('saved', false, 'reason', 'provider_result_preserved'); END IF;
  UPDATE public.postura_scans SET status='done', result=p_result, updated_at=now() WHERE id=p_scan_id;
  RETURN jsonb_build_object('saved', true);
END $$;
REVOKE ALL ON FUNCTION public.fn_postura_save_local_result(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fn_postura_save_local_result(uuid,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
