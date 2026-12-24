-- Push agendador + anti-spam + deep links (mapa-push-nine, Bloco 4 nota 9).
--
-- What this adds:
--   1. push_dispatch_log: server ledger of scheduled pushes. It is the
--      anti-spam memory (teto 5/dia, espaçamento, pausa após 3 ignorados)
--      and the dedupe claim: unique(user_id, slot_key) means a slot sends
--      at most once per student per local day, even if cron overlaps.
--   2. pg_cron job 'nine-push-scheduler' every 15min calling the
--      push-scheduler Edge Function with x-push-dispatch-secret from
--      Vault (same secret send-push already uses; no new secret).
--      If the Vault secret is absent the Edge Function returns 401 and
--      nothing is sent unauthenticated.
--
-- Post-merge (dev, palavra do Roni): apply this migration + deploy the
-- push-scheduler Edge Function (+ redeploy send-push for event_type
-- classification). Comercial/recompra stays OFF by default in code
-- (category opt-in) until Roni decides; vencimento stays with
-- billing-notices, not duplicated here.

CREATE TABLE IF NOT EXISTS public.push_dispatch_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL,
  slot_key text NOT NULL,
  notification_id uuid REFERENCES public.notifications(id) ON DELETE SET NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT push_dispatch_log_slot_unique UNIQUE (user_id, slot_key)
);

CREATE INDEX IF NOT EXISTS idx_push_dispatch_log_user_sent
  ON public.push_dispatch_log (user_id, sent_at DESC);

-- Service-role only: the scheduler reads/writes it; students never do.
ALTER TABLE public.push_dispatch_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_dispatch_log FROM public, anon, authenticated;

-- Idempotent (re)install of the 15min scheduler job, following the
-- existing cron -> net.http_post + Vault secret pattern
-- (fitpro-core-integration).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'nine-push-scheduler') THEN
    PERFORM cron.unschedule('nine-push-scheduler');
  END IF;
END $$;

SELECT cron.schedule('nine-push-scheduler', '*/15 * * * *', $job$
  SELECT net.http_post(
    url := 'https://mfrydtrzjxscbkaiwfnw.supabase.co/functions/v1/push-scheduler',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-dispatch-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets
        WHERE name = 'PUSH_DISPATCH_SECRET' LIMIT 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$job$);

-- Enable manually after validating the production endpoint and credentials.
SELECT cron.alter_job((SELECT jobid FROM cron.job WHERE jobname = 'nine-push-scheduler'), active := false);
