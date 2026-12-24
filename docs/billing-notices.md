# Recibo/boas-vindas + aviso de vencimento

A migração cria o trigger e o agendador desativados. Antes de ativar, validar o remetente, a janela retroativa e o envio com x-dry-run definido como 1. Os avisos não alteram o plano nem fazem débitos.

## Fluxo

1. **Recibo imediato** — trigger `trg_billing_receipt_on_paid` em
   `public.infinitepay_orders` quando `status` vira `paid`: insere o
   aviso no ledger e uma linha em `public.notifications` (inbox +
   push pelo trigger existente `trg_dispatch_push_on_notification` →
   `send-push`). Falha no aviso nunca derruba o pagamento confirmado.
2. **Scan agendado** — pg_cron `fitpro-billing-notices` a cada 15 min
   chama a Edge Function `billing-notices` (mesmo `x-job-token` do
   `infinitepay-reconcile`). Ela roda `fn_billing_notices_enqueue()`:
   - recibos de pedidos pagos nos últimos 7 dias sem aviso (backstop);
   - `expiry_7d`: `user_subscriptions.expires_at` em (1d, 7d];
   - `expiry_1d`: vence em até 1 dia;
   - `expired`: venceu há até 7 dias.
   Assinatura já renovada (outra ativa com vencimento maior ou sem
   vencimento) não gera aviso da antiga.
3. **E-mail** — a mesma função reivindica avisos pendentes
   (`fn_billing_notices_claim`, lease de 15 min, máx. 5 tentativas) e
   envia via Resend (mesma infra do `fitpro-support`), com
   `Idempotency-Key: billing-notice-<id>`. Valor/período do recibo vêm
   do pedido real (`amount_cents`, `period`), nunca de constante.

## Idempotência

- `private.billing_notices.dedupe_key` UNIQUE
  (`receipt:<order_id>`, `expiry_7d|expiry_1d|expired:<subscription_id>`):
  rodar o scan de novo não duplica inbox, push nem e-mail.
- Claim com `FOR UPDATE SKIP LOCKED` + lease: duas execuções do cron
  não enviam o mesmo e-mail; `fn_billing_notice_finish` repetido é no-op.
- Sem `RESEND_API_KEY`/`BILLING_FROM_EMAIL` (fallback
  `SUPPORT_FROM_EMAIL`): inbox/push saem, e-mail fica `pending` —
  nunca marcado como enviado nem descartado.

## Pós-merge (Codex/Roni)

1. Aplicar a migration `20261224123700_billing_notices_receipt_and_expiry.sql`.
2. Deploy da Edge Function `billing-notices`
   (`verify_jwt = false` já está no `supabase/config.toml`; a auth é o
   `x-job-token` conferido dentro do handler).
3. Confirmar secrets da função: `RESEND_API_KEY` e remetente verificado
   em `BILLING_FROM_EMAIL` (ou reaproveitar `SUPPORT_FROM_EMAIL`).
   Push depende do `PUSH_DISPATCH_SECRET` já existente (Vault + função).

## Aceite (sem compra real)

Com usuário de teste, em staging ou com rollback:

1. Assinatura ativa com `expires_at = now() + 6 days` →
   `SELECT public.fn_billing_notices_enqueue();` gera 1 notification
   `billing_expiry_7d` + push; rodar de novo gera 0 novos.
2. `expires_at = now() + 12 hours` → `billing_expiry_1d` uma vez só.
3. `expires_at = now() - 1 hour`, status `expired` → `billing_expired`.
4. Pedido de teste virando `paid` → notification
   `billing_receipt_welcome` imediata; próximo cron envia 1 e-mail de
   recibo com valor/período/vencimento do pedido; repetir o cron não
   reenvia (ledger `email_status='sent'`).
5. Assinatura antiga vencendo + renovação ativa por cima → nenhum aviso
   da antiga.
