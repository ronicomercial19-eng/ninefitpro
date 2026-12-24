-- Porta: vencimento avisa + recibo/boas-vindas.
--
-- Hoje a compra (infinitepay_orders.status='paid' -> user_subscriptions)
-- não gera recibo nenhum e o vencimento (user_subscriptions.expires_at)
-- expira em silêncio: sem renovação automática, o aluno só descobre
-- quando o acesso fecha.
--
-- Desenho (idempotente, sem duplicar):
--   private.billing_notices é o ledger. dedupe_key UNIQUE é a trava:
--     receipt:<order_id>            recibo/boas-vindas pós-pedido pago
--     expiry_7d:<subscription_id>   vence em até 7 dias (e mais de 1)
--     expiry_1d:<subscription_id>   vence em até 1 dia
--     expired:<subscription_id>     venceu (janela de 7 dias p/ catch-up)
--   Ao enfileirar, insere também em public.notifications: o trigger
--   existente trg_dispatch_push_on_notification dispara o push
--   (send-push, com PUSH_DISPATCH_SECRET no Vault). Inbox + push saem
--   mesmo se o e-mail estiver desligado.
--   O e-mail (Resend, mesma infra do fitpro-support) é enviado pela
--   Edge Function billing-notices, agendada via pg_cron a cada 15 min
--   com o mesmo x-job-token do infinitepay-reconcile. Claim com
--   SKIP LOCKED + lease: duas execuções não mandam o mesmo e-mail;
--   retry até 5 tentativas; Idempotency-Key do Resend = id do aviso.
--
-- Sem preço novo, sem cobrança, sem renovação automática: só aviso.
-- Pós-merge: aplicar esta migration, deploy billing-notices e confirmar
-- RESEND_API_KEY + BILLING_FROM_EMAIL (ou SUPPORT_FROM_EMAIL) nas
-- secrets da função. Sem essas secrets, inbox/push funcionam e o
-- e-mail fica pendente (não é marcado como enviado nem descartado).

CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE IF NOT EXISTS private.billing_notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('receipt_welcome','expiry_7d','expiry_1d','expired')),
  dedupe_key text NOT NULL UNIQUE,
  order_id uuid REFERENCES public.infinitepay_orders(id) ON DELETE SET NULL,
  subscription_id uuid REFERENCES public.user_subscriptions(id) ON DELETE SET NULL,
  notification_id uuid,
  email_status text NOT NULL DEFAULT 'pending'
    CHECK (email_status IN ('pending','sending','sent','failed','skipped')),
  email_attempts integer NOT NULL DEFAULT 0,
  email_last_error text,
  claimed_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.billing_notices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.billing_notices FROM PUBLIC, anon, authenticated;
GRANT ALL ON private.billing_notices TO service_role;

CREATE INDEX IF NOT EXISTS idx_billing_notices_email_queue
  ON private.billing_notices (created_at)
  WHERE email_status IN ('pending','failed','sending');

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_expiry_notices
  ON public.user_subscriptions (expires_at)
  WHERE expires_at IS NOT NULL;

-- Insere ledger + notification uma única vez por dedupe_key.
-- Retorna o id do aviso, ou NULL se já existia (duplicata = no-op).
CREATE OR REPLACE FUNCTION private.fn_billing_notice_enqueue(
  p_user_id uuid, p_kind text, p_dedupe_key text,
  p_order_id uuid, p_subscription_id uuid,
  p_severity text, p_title text, p_message text, p_action_url text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_notice_id uuid; v_notification_id uuid;
BEGIN
  INSERT INTO private.billing_notices (user_id, kind, dedupe_key, order_id, subscription_id)
  VALUES (p_user_id, p_kind, p_dedupe_key, p_order_id, p_subscription_id)
  ON CONFLICT (dedupe_key) DO NOTHING
  RETURNING id INTO v_notice_id;
  IF v_notice_id IS NULL THEN RETURN NULL; END IF;

  INSERT INTO public.notifications
    (user_id, type, event_type, title, message, related_table, related_id, action_url)
  VALUES
    (p_user_id, p_severity::public.notification_type, 'billing_' || p_kind,
     p_title, p_message,
     CASE WHEN p_order_id IS NOT NULL THEN 'infinitepay_orders' ELSE 'user_subscriptions' END,
     COALESCE(p_order_id, p_subscription_id), p_action_url)
  RETURNING id INTO v_notification_id;

  UPDATE private.billing_notices SET notification_id = v_notification_id WHERE id = v_notice_id;
  RETURN v_notice_id;
END $$;
REVOKE ALL ON FUNCTION private.fn_billing_notice_enqueue(uuid,text,text,uuid,uuid,text,text,text,text)
  FROM PUBLIC, anon, authenticated;

-- Recibo imediato quando o pedido vira 'paid'. Nunca bloqueia a
-- confirmação do pagamento: qualquer falha aqui é revertida na
-- subtransação e o scan do cron (fn_billing_notices_enqueue) refaz.
CREATE OR REPLACE FUNCTION private.fn_billing_receipt_on_paid()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_expires timestamptz;
BEGIN
  IF NEW.status IS DISTINCT FROM 'paid' OR NEW.verification_state IS DISTINCT FROM 'confirmed' OR NEW.subscription_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'paid' THEN RETURN NEW; END IF;
  BEGIN
    SELECT expires_at INTO v_expires FROM public.user_subscriptions WHERE id = NEW.subscription_id AND user_id = NEW.user_id;
    IF NOT FOUND THEN RETURN NEW; END IF;
    PERFORM private.fn_billing_notice_enqueue(
      NEW.user_id, 'receipt_welcome', 'receipt:' || NEW.id::text,
      NEW.id, NEW.subscription_id, 'success',
      'Pagamento confirmado. Bem-vindo!',
      'Recebemos seu pagamento e seu acesso está ativo'
        || CASE WHEN v_expires IS NOT NULL
             THEN ' até ' || to_char(v_expires AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY') || '.'
             ELSE '.' END
        || ' Consulte os detalhes da assinatura no app.',
      '/9fit/notificacoes');
  EXCEPTION WHEN OTHERS THEN
    -- Aviso nunca derruba pagamento confirmado; o cron tenta de novo.
    NULL;
  END;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.fn_billing_receipt_on_paid() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_billing_receipt_on_paid ON public.infinitepay_orders;
CREATE TRIGGER trg_billing_receipt_on_paid
AFTER INSERT OR UPDATE OF status ON public.infinitepay_orders
FOR EACH ROW EXECUTE FUNCTION private.fn_billing_receipt_on_paid();
ALTER TABLE public.infinitepay_orders DISABLE TRIGGER trg_billing_receipt_on_paid;

-- Scan idempotente: recibos recentes sem aviso (backstop do trigger)
-- + vencimento próximo/expirado. Rodar de novo não duplica nada.
-- Assinatura já renovada (outra ativa com expires_at maior, ou sem
-- vencimento) não recebe aviso da assinatura antiga.
CREATE OR REPLACE FUNCTION public.fn_billing_notices_enqueue()
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  r record; v_id uuid;
  v_receipts integer := 0; v_expiry_7d integer := 0;
  v_expiry_1d integer := 0; v_expired integer := 0;
BEGIN
  -- Recibos: pedidos pagos nos últimos 7 dias ainda sem aviso.
  FOR r IN
    SELECT o.id AS order_id, o.user_id, o.subscription_id, s.expires_at
    FROM public.infinitepay_orders o
    LEFT JOIN public.user_subscriptions s ON s.id = o.subscription_id
    WHERE o.status = 'paid' AND o.verification_state = 'confirmed' AND s.user_id = o.user_id AND o.paid_at >= now() - interval '7 days'
  LOOP
    v_id := private.fn_billing_notice_enqueue(
      r.user_id, 'receipt_welcome', 'receipt:' || r.order_id::text,
      r.order_id, r.subscription_id, 'success',
      'Pagamento confirmado. Bem-vindo!',
      'Recebemos seu pagamento e seu acesso está ativo'
        || CASE WHEN r.expires_at IS NOT NULL
             THEN ' até ' || to_char(r.expires_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY') || '.'
             ELSE '.' END
        || ' Consulte os detalhes da assinatura no app.',
      '/9fit/notificacoes');
    IF v_id IS NOT NULL THEN v_receipts := v_receipts + 1; END IF;
  END LOOP;

  -- Vencimento: assinatura vigente mais longa do usuário, sem renovação por cima.
  FOR r IN
    SELECT s.id AS subscription_id, s.user_id, s.expires_at, s.status
    FROM public.user_subscriptions s
    WHERE s.expires_at IS NOT NULL
      AND s.expires_at > now() - interval '7 days'
      AND s.expires_at <= now() + interval '7 days'
      AND s.status IN ('active','trialing','expired')
      AND NOT EXISTS (
        SELECT 1 FROM public.user_subscriptions newer
        WHERE newer.user_id = s.user_id AND newer.id <> s.id
          AND newer.status IN ('active','trialing')
          AND (newer.expires_at IS NULL OR newer.expires_at > s.expires_at + interval '1 day'))
  LOOP
    IF r.expires_at <= now() THEN
      v_id := private.fn_billing_notice_enqueue(
        r.user_id, 'expired', 'expired:' || r.subscription_id::text,
        NULL, r.subscription_id, 'warning',
        'Seu acesso venceu',
        'Seu acesso venceu em '
          || to_char(r.expires_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY')
          || '. Renove quando quiser para continuar de onde parou.',
        '/9fit/planos');
      IF v_id IS NOT NULL THEN v_expired := v_expired + 1; END IF;
    ELSIF r.expires_at <= now() + interval '1 day' THEN
      v_id := private.fn_billing_notice_enqueue(
        r.user_id, 'expiry_1d', 'expiry_1d:' || r.subscription_id::text,
        NULL, r.subscription_id, 'warning',
        'Seu acesso vence em até 24 horas',
        'Seu acesso vence em '
          || to_char(r.expires_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY')
          || '. Confira as condições da assinatura no app.',
        '/9fit/planos');
      IF v_id IS NOT NULL THEN v_expiry_1d := v_expiry_1d + 1; END IF;
    ELSE
      v_id := private.fn_billing_notice_enqueue(
        r.user_id, 'expiry_7d', 'expiry_7d:' || r.subscription_id::text,
        NULL, r.subscription_id, 'info',
        'Seu acesso vence em breve',
        'Seu acesso vence em '
          || to_char(r.expires_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY')
          || '. Confira as condições da assinatura no app.',
        '/9fit/planos');
      IF v_id IS NOT NULL THEN v_expiry_7d := v_expiry_7d + 1; END IF;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'receipts', v_receipts, 'expiry_7d', v_expiry_7d,
    'expiry_1d', v_expiry_1d, 'expired', v_expired);
END $$;
REVOKE ALL ON FUNCTION public.fn_billing_notices_enqueue() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_billing_notices_enqueue() TO service_role;

-- Claim de e-mails pendentes (lease de 15 min, máx. 5 tentativas).
-- Retorna só o necessário para montar o e-mail; valor/período vêm do
-- pedido real, nunca de constante.
CREATE OR REPLACE FUNCTION public.fn_billing_notices_claim(p_limit integer DEFAULT 20)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_rows jsonb;
BEGIN
  WITH claimed AS (
    UPDATE private.billing_notices n
    SET email_status = 'sending', claimed_at = now()
    WHERE n.id IN (
      SELECT id FROM private.billing_notices
      WHERE email_attempts < 5
        AND (email_status IN ('pending','failed')
             OR (email_status = 'sending' AND claimed_at < now() - interval '15 minutes'))
      ORDER BY created_at
      LIMIT least(greatest(coalesce(p_limit, 20), 1), 50)
      FOR UPDATE SKIP LOCKED)
    RETURNING n.id, n.user_id, n.kind, n.dedupe_key, n.order_id, n.subscription_id)
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'kind', c.kind, 'dedupe_key', c.dedupe_key,
      'email', nullif(u.email, ''),
      'amount_cents', o.amount_cents, 'period', o.period, 'paid_at', o.paid_at,
      'expires_at', s.expires_at) ORDER BY c.id), '[]'::jsonb)
  INTO v_rows
  FROM claimed c
  LEFT JOIN auth.users u ON u.id = c.user_id
  LEFT JOIN public.infinitepay_orders o ON o.id = c.order_id
  LEFT JOIN public.user_subscriptions s ON s.id = c.subscription_id;
  RETURN v_rows;
END $$;
REVOKE ALL ON FUNCTION public.fn_billing_notices_claim(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_billing_notices_claim(integer) TO service_role;

-- Fecha um claim. Só age sobre aviso em 'sending': finish repetido é no-op.
CREATE OR REPLACE FUNCTION public.fn_billing_notice_finish(
  p_id uuid, p_status text, p_error text DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_updated integer;
BEGIN
  IF p_status NOT IN ('sent','failed','skipped') THEN
    RAISE EXCEPTION 'invalid_billing_notice_status';
  END IF;
  UPDATE private.billing_notices
  SET email_status = p_status,
      email_attempts = email_attempts + CASE WHEN p_status = 'failed' THEN 1 ELSE 0 END,
      email_last_error = CASE WHEN p_status = 'failed' THEN left(coalesce(p_error, 'send_failed'), 200) ELSE NULL END,
      sent_at = CASE WHEN p_status = 'sent' THEN now() ELSE sent_at END,
      claimed_at = NULL
  WHERE id = p_id AND email_status = 'sending';
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END $$;
REVOKE ALL ON FUNCTION public.fn_billing_notice_finish(uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_billing_notice_finish(uuid,text,text) TO service_role;

-- Agenda a Edge Function (mesmo padrão do fitpro-payment-reconcile).
-- 15 min: recibo por e-mail sai rápido; vencimento é idempotente.
SELECT cron.schedule('fitpro-billing-notices', '*/15 * * * *', $job$
  SELECT net.http_post(
    url := 'https://mfrydtrzjxscbkaiwfnw.supabase.co/functions/v1/billing-notices',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-job-token', (SELECT job_token FROM private.fitpro_billing_jobs WHERE singleton)),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);
$job$);

NOTIFY pgrst, 'reload schema';

-- Enable manually after validating the production endpoint and credentials.
SELECT cron.alter_job((SELECT jobid FROM cron.job WHERE jobname = 'fitpro-billing-notices'), active := false);
