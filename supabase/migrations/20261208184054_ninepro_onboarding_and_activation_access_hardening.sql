SET lock_timeout = '3s';
ALTER POLICY "Only permanent users can view activation_events" ON public.activation_events USING ((SELECT auth.uid()) = user_id AND coalesce(((SELECT auth.jwt())->>'is_anonymous')::boolean,false)=false);
ALTER POLICY perm_only_select ON public.activation_events USING ((SELECT auth.uid()) = user_id AND coalesce(((SELECT auth.jwt())->>'is_anonymous')::boolean,false)=false);
ALTER POLICY perm_only_insert ON public.activation_events WITH CHECK ((SELECT auth.uid()) = user_id AND coalesce(((SELECT auth.jwt())->>'is_anonymous')::boolean,false)=false);
CREATE POLICY ninepro_activation_permanent_guard ON public.activation_events AS RESTRICTIVE FOR ALL TO authenticated USING (coalesce(((SELECT auth.jwt())->>'is_anonymous')::boolean,false)=false) WITH CHECK (coalesce(((SELECT auth.jwt())->>'is_anonymous')::boolean,false)=false);
CREATE OR REPLACE FUNCTION public.fn_revisar_alerta_onboarding(p_alert_id uuid,p_status text,p_note text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_athlete_id uuid;
BEGIN
 IF auth.uid() IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean,false) THEN RAISE EXCEPTION 'authentication_required' USING ERRCODE='42501'; END IF;
 IF p_status IS NULL OR p_status NOT IN ('reviewed','dismissed') THEN RAISE EXCEPTION 'status invalido' USING ERRCODE='22023'; END IF;
 SELECT athlete_id INTO v_athlete_id FROM public.onboarding_review_alerts WHERE id=p_alert_id;
 IF v_athlete_id IS NULL OR NOT private.fitpro_can_manage_athlete(v_athlete_id) THEN RAISE EXCEPTION 'athlete_access_denied' USING ERRCODE='42501'; END IF;
 UPDATE public.onboarding_review_alerts SET status=p_status,reviewed_by=auth.uid(),reviewed_at=now(),review_note=p_note WHERE id=p_alert_id;
END $fn$;
CREATE OR REPLACE FUNCTION public.fn_listar_alertas_onboarding(p_status text DEFAULT 'pending') RETURNS TABLE(id uuid,athlete_id uuid,athlete_name text,raw_text text,current_pain boolean,status text,created_at timestamptz) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
BEGIN
 IF auth.uid() IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean,false) THEN RAISE EXCEPTION 'authentication_required' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT a.id,a.athlete_id,at.name,a.raw_text,a.current_pain,a.status,a.created_at FROM public.onboarding_review_alerts a JOIN public.athletes at ON at.id=a.athlete_id WHERE a.status=p_status AND private.fitpro_can_manage_athlete(at.id) ORDER BY a.current_pain DESC,a.created_at ASC;
END $fn$;
DO $patch$
DECLARE v_def text;
BEGIN
 SELECT pg_get_functiondef('public.fn_limite_sessao_por_pdi(uuid)'::regprocedure) INTO v_def;
 IF position('PERFORM fitpro_internal.assert_athlete_access' IN v_def)=0 THEN
 v_def:=replace(v_def,E'BEGIN\n',E'BEGIN\n  PERFORM fitpro_internal.assert_athlete_access(p_athlete_id);\n');
 EXECUTE v_def;
 END IF;
END $patch$;
REVOKE EXECUTE ON FUNCTION public.fn_listar_alertas_onboarding(text),public.fn_revisar_alerta_onboarding(uuid,text,text),public.fn_limite_sessao_por_pdi(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fn_listar_alertas_onboarding(text),public.fn_revisar_alerta_onboarding(uuid,text,text),public.fn_limite_sessao_por_pdi(uuid) TO authenticated,service_role;
REVOKE EXECUTE ON FUNCTION public.fn_sincronizar_alertas_onboarding() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_sincronizar_alertas_onboarding() TO service_role;

