SET lock_timeout = '3s';
-- These functions belong to authenticated training workflows. The pain RPC
-- already asserts athlete access; this removes its unnecessary anonymous entry.
REVOKE EXECUTE ON FUNCTION public.fn_aplicar_limite_pdi_bloco9(jsonb,text[],integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.fn_reportar_dor(uuid,uuid,text,text[],date) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.sp_enforce_aluno_limit() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_aplicar_limite_pdi_bloco9(jsonb,text[],integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fn_reportar_dor(uuid,uuid,text,text[],date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sp_enforce_aluno_limit() TO authenticated, service_role;
