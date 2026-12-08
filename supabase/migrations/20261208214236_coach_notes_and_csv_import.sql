CREATE TABLE public.coach_student_notes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),athlete_id uuid NOT NULL REFERENCES public.athletes(id) ON DELETE CASCADE,
 author_id uuid NOT NULL,body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 3000),created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX coach_student_notes_history ON public.coach_student_notes(athlete_id,created_at DESC);
ALTER TABLE public.coach_student_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.coach_student_notes FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.coach_student_notes TO authenticated;
CREATE POLICY coach_notes_read ON public.coach_student_notes FOR SELECT TO authenticated
 USING(private.fitpro_current_access() AND private.fitpro_can_manage_athlete(athlete_id));
CREATE POLICY coach_notes_insert ON public.coach_student_notes FOR INSERT TO authenticated
 WITH CHECK(author_id=(SELECT auth.uid()) AND private.fitpro_current_access() AND private.fitpro_can_manage_athlete(athlete_id));

-- Preserve the existing authorization/context implementation; add dated notes before the larger history sections.
DO $patch$
DECLARE definition text; needle text := '''daily_context'',v_context,';
BEGIN
 SELECT pg_get_functiondef('public.fn_coach_student_context(uuid)'::regprocedure) INTO definition;
 IF position('''coach_notes''' IN definition)=0 THEN
  IF (length(definition)-length(replace(definition,needle,'')))/length(needle)<>1 THEN RAISE EXCEPTION 'coach_context_patch_not_unique'; END IF;
  definition:=replace(definition,needle,$replacement$'coach_notes',coalesce((SELECT jsonb_agg(t ORDER BY created_at DESC,id DESC) FROM (SELECT id,body,created_at FROM public.coach_student_notes WHERE athlete_id=p_athlete_id ORDER BY created_at DESC,id DESC LIMIT 30)t),'[]'::jsonb),
 'daily_context',v_context,$replacement$);
  EXECUTE definition;
 END IF;
END $patch$;

CREATE TABLE private.student_import_receipts(request_id uuid PRIMARY KEY,author_id uuid NOT NULL,fingerprint text NOT NULL,result jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE private.student_import_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.student_import_receipts FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.fn_import_coach_students(p_rows jsonb,p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); role_name text; item jsonb; receipt private.student_import_receipts; fingerprint text;
 email_value text; inserted_id uuid; created integer:=0; skipped integer:=0; result jsonb; rows_result jsonb:='[]';
BEGIN
 IF actor IS NULL OR (auth.jwt()->>'is_anonymous')::boolean IS DISTINCT FROM FALSE THEN RAISE EXCEPTION 'authentication_required' USING ERRCODE='42501'; END IF;
 SELECT role::text INTO role_name FROM public.profiles WHERE user_id=actor AND is_active IS NOT FALSE;
 IF role_name IS NULL OR role_name NOT IN('professor','trainer','admin','super_admin') OR NOT private.fitpro_current_access() THEN RAISE EXCEPTION 'coach_access_denied' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL OR p_rows IS NULL OR jsonb_typeof(p_rows)<>'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 500 OR octet_length(p_rows::text)>2000000 THEN RAISE EXCEPTION 'invalid_import'; END IF;
 fingerprint:=md5(p_rows::text);PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 SELECT * INTO receipt FROM private.student_import_receipts WHERE request_id=p_request_id;
 IF FOUND THEN IF receipt.author_id<>actor OR receipt.fingerprint<>fingerprint THEN RAISE EXCEPTION 'request_conflict'; END IF; RETURN receipt.result; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_rows) s GROUP BY lower(btrim(s->>'email')) HAVING count(*)>1) THEN RAISE EXCEPTION 'duplicate_csv_email'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('student-import:'||actor::text,0));
 -- Serialize matching emails across coaches in a deterministic order.
 PERFORM pg_advisory_xact_lock(hashtextextended('student-email:'||email_key,0)) FROM (SELECT DISTINCT lower(btrim(value->>'email')) email_key FROM jsonb_array_elements(p_rows) ORDER BY 1) emails;
 FOR item IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
  email_value:=lower(btrim(item->>'email'));
  IF length(btrim(coalesce(item->>'name',''))) NOT BETWEEN 2 AND 160 OR email_value IS NULL OR length(email_value)>254 OR email_value!~'^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
   OR length(coalesce(item->>'phone',''))>40 OR length(coalesce(item->>'goal',''))>200
   OR coalesce(item->>'level','') NOT IN('','iniciante','intermediario','avancado','beginner','intermediate','advanced') THEN RAISE EXCEPTION 'invalid_csv_student'; END IF;
  IF EXISTS(SELECT 1 FROM public.athletes WHERE lower(btrim(email))=email_value) THEN
   skipped:=skipped+1;rows_result:=rows_result||jsonb_build_array(jsonb_build_object('email',email_value,'status','already_exists'));CONTINUE;
  END IF;
  INSERT INTO public.athletes(coach_id,name,email,phone,primary_goal,experience_level,activated,password_changed,metadata)
   VALUES(actor,btrim(item->>'name'),email_value,nullif(btrim(item->>'phone'),''),nullif(btrim(item->>'goal'),''),nullif(item->>'level',''),false,false,jsonb_build_object('import_source','csv','import_request',p_request_id)) RETURNING id INTO inserted_id;
  created:=created+1;rows_result:=rows_result||jsonb_build_array(jsonb_build_object('email',email_value,'status','created','id',inserted_id));
 END LOOP;
 result:=jsonb_build_object('saved',true,'created',created,'skipped',skipped,'rows',rows_result);
 INSERT INTO private.student_import_receipts(request_id,author_id,fingerprint,result)VALUES(p_request_id,actor,fingerprint,result);RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.fn_import_coach_students(jsonb,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fn_import_coach_students(jsonb,uuid) TO authenticated;
