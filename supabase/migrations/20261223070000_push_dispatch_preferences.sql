-- Item 2 (performance+push): make notification -> push dispatch actually
-- reach send-push. The previous trigger posted {user_id,title,body,url}
-- with no Authorization and no notification_id, while send-push requires
-- {notification_id} plus either the recipient JWT or x-push-dispatch-secret,
-- so every dispatch was rejected and push never left the inbox.
--
-- The dispatch secret lives in Vault under the name PUSH_DISPATCH_SECRET
-- and must equal the Edge Function secret of the same name. When it is
-- absent the trigger is a no-op: the inbox row still exists, nothing is
-- sent unauthenticated.

ALTER TABLE public.push_subscriptions
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user
  ON public.push_subscriptions (user_id);

-- Upsert on endpoint conflict needs UPDATE on the owner's own row.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'push_subscriptions'
      AND cmd IN ('UPDATE', 'ALL')
  ) THEN
    CREATE POLICY "push: own update" ON public.push_subscriptions
      FOR UPDATE TO authenticated
      USING (user_id = (SELECT auth.uid()))
      WITH CHECK (user_id = (SELECT auth.uid()));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.fn_dispatch_push_on_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_secret text;
BEGIN
  SELECT decrypted_secret INTO v_secret
  FROM vault.decrypted_secrets
  WHERE name = 'PUSH_DISPATCH_SECRET'
  LIMIT 1;

  IF v_secret IS NULL OR v_secret = '' THEN
    RETURN NEW;
  END IF;

  PERFORM net.http_post(
    url := 'https://mfrydtrzjxscbkaiwfnw.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-dispatch-secret', v_secret
    ),
    body := jsonb_build_object('notification_id', NEW.id)
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_dispatch_push_on_notification ON public.notifications;
CREATE TRIGGER trg_dispatch_push_on_notification
AFTER INSERT ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.fn_dispatch_push_on_notification();
