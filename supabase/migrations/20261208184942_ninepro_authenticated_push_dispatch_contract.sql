SET lock_timeout='3s';
DO $secret$ BEGIN
IF NOT EXISTS(SELECT 1 FROM vault.secrets WHERE name='NINEPRO_PUSH_DISPATCH_TOKEN') THEN
 PERFORM vault.create_secret(gen_random_uuid()::text||gen_random_uuid()::text,'NINEPRO_PUSH_DISPATCH_TOKEN','Internal database-to-push authentication');
END IF;
END $secret$;
CREATE OR REPLACE FUNCTION public.fn_validate_push_dispatch_token(p_token text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $f$
 SELECT coalesce(length(p_token)>=64 AND EXISTS(SELECT 1 FROM vault.decrypted_secrets WHERE name='NINEPRO_PUSH_DISPATCH_TOKEN' AND decrypted_secret=p_token),false);
$f$;
REVOKE EXECUTE ON FUNCTION public.fn_validate_push_dispatch_token(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fn_validate_push_dispatch_token(text) TO service_role;
CREATE OR REPLACE FUNCTION public.fn_dispatch_push_on_notification() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE v_token text;
BEGIN
 SELECT decrypted_secret INTO v_token FROM vault.decrypted_secrets WHERE name='NINEPRO_PUSH_DISPATCH_TOKEN';
 IF v_token IS NULL THEN RAISE EXCEPTION 'push_dispatch_not_configured'; END IF;
 PERFORM net.http_post(
 url:='https://mfrydtrzjxscbkaiwfnw.supabase.co/functions/v1/send-push',
 headers:=jsonb_build_object('Content-Type','application/json','x-push-dispatch-token',v_token),
 body:=jsonb_build_object('notification_id',NEW.id),
 timeout_milliseconds:=5000);
 RETURN NEW;
END $f$;
