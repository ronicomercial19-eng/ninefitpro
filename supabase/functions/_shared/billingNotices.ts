// Recibo/boas-vindas + aviso de vencimento por e-mail (Resend).
//
// A fila e a idempotência vivem no banco (private.billing_notices,
// migration 20261224123700): dedupe_key UNIQUE garante um aviso por
// pedido/assinatura, claim com lease garante um envio por vez, e o
// Idempotency-Key do Resend é o id do aviso (retry não duplica).
// Inbox + push são inseridos no enqueue (notifications -> send-push),
// então este handler cuida só do e-mail. Sem RESEND_API_KEY/remetente,
// ele enfileira inbox/push e NÃO reivindica e-mails: ficam pendentes
// para quando a secret existir, nunca marcados como enviados.

export type BillingNoticeKind =
  | "receipt_welcome"
  | "expiry_7d"
  | "expiry_1d"
  | "expired";

export interface BillingNoticeRow {
  id: string;
  kind: BillingNoticeKind;
  dedupe_key: string;
  email: string | null;
  amount_cents: number | null;
  period: string | null;
  paid_at: string | null;
  expires_at: string | null;
}

type Dependencies = {
  db: any;
  fetcher: typeof fetch;
  resendApiKey?: string;
  fromEmail?: string;
};

const reply = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const money = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const dateBR = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
};

const periodLabel = (period: string | null) =>
  period === "annual" ? "12 meses de acesso" : period === "basic" ? "1 mês de acesso" : null;

/** Assunto + corpo do e-mail. Valor/período vêm do pedido real. */
export function billingNoticeEmail(row: BillingNoticeRow): { subject: string; text: string } {
  const expires = dateBR(row.expires_at);
  if (row.kind === "receipt_welcome") {
    const lines = [
      "Pagamento confirmado. Bem-vindo!",
      "",
      "Recebemos seu pagamento e seu acesso está ativo.",
    ];
    if (typeof row.amount_cents === "number") lines.push(`Valor: ${money(row.amount_cents)}`);
    const period = periodLabel(row.period);
    if (period) lines.push(`Período: ${period}`);
    const paid = dateBR(row.paid_at);
    if (paid) lines.push(`Pago em: ${paid}`);
    if (expires) lines.push(`Acesso até: ${expires}`);
    lines.push(
      "",
      "Consulte os detalhes da sua assinatura no app.",
      "",
      "— NINE",
    );
    return { subject: "Pagamento confirmado — seu acesso está ativo", text: lines.join("\n") };
  }
  if (row.kind === "expired") {
    return {
      subject: "Seu acesso venceu",
      text: [
        `Seu acesso venceu${expires ? ` em ${expires}` : ""}.`,
        "",
        "Renove quando quiser, direto no app, para continuar de onde parou.",
        "Confira as condições do seu plano no app.",
        "",
        "— NINE",
      ].join("\n"),
    };
  }
  const when = row.kind === "expiry_1d" ? "vence em até 24 horas" : "vence em breve";
  return {
    subject: `Seu acesso ${when}${expires ? ` (${expires})` : ""}`,
    text: [
      `Seu acesso ${when}${expires ? `, em ${expires}` : ""}.`,
      "",
      "Confira a data e as condições da sua assinatura no app.",
      "",
      "— NINE",
    ].join("\n"),
  };
}

export function createBillingNoticesHandler({ db, fetcher, resendApiKey, fromEmail }: Dependencies) {
  return async (req: Request) => {
    if (req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
    const token = req.headers.get("x-job-token") || "";
    if (token.length < 64 || token.length > 128) return reply({ error: "unauthorized" }, 401);
    const auth = await db.rpc("fn_fitpro_check_job_token", { p_token: token });
    if (auth.error) return reply({ error: "job_auth_unavailable" }, 503);
    if (auth.data !== true) return reply({ error: "unauthorized" }, 401);

    if (req.headers.get("x-dry-run") === "1") {
      return reply({ dry_run: true, has_sender: !!fromEmail, has_provider: !!resendApiKey, email_configured: Boolean(resendApiKey && fromEmail) });
    }

    // Enqueue sempre: inbox + push não dependem do e-mail estar configurado.
    const enqueued = await db.rpc("fn_billing_notices_enqueue");
    if (enqueued.error) return reply({ error: "enqueue_unavailable" }, 503);

    if (!resendApiKey || !fromEmail) {
      return reply({
        job: "fitpro-billing-notices",
        enqueued: enqueued.data ?? null,
        email_configured: false,
        claimed: 0,
        sent: 0,
        failed: 0,
        skipped: 0,
      });
    }

    const claim = await db.rpc("fn_billing_notices_claim", { p_limit: 20 });
    if (claim.error || !Array.isArray(claim.data)) {
      return reply({ error: "claim_unavailable", enqueued: enqueued.data ?? null }, 503);
    }
    const rows = claim.data as BillingNoticeRow[];
    let sent = 0, failed = 0, skipped = 0;

    for (const row of rows) {
      const finish = async (status: string, error?: string) => {
        const done = await db.rpc("fn_billing_notice_finish", {
          p_id: row.id,
          p_status: status,
          p_error: error ?? null,
        });
        if (done.error) failed++;
      };
      if (!row.email) {
        skipped++;
        await finish("skipped", "no_email_on_account");
        continue;
      }
      const { subject, text } = billingNoticeEmail(row);
      try {
        const response = await fetcher("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
            "Idempotency-Key": `billing-notice-${row.id}`,
          },
          body: JSON.stringify({ from: fromEmail, to: [row.email], subject, text }),
          signal: AbortSignal.timeout(15000),
        });
        if (response.ok) {
          sent++;
          await finish("sent");
        } else {
          failed++;
          await finish("failed", `resend_http_${response.status}`);
        }
      } catch {
        failed++;
        await finish("failed", "resend_request_failed");
      }
    }

    return reply({
      job: "fitpro-billing-notices",
      enqueued: enqueued.data ?? null,
      email_configured: true,
      claimed: rows.length,
      sent,
      failed,
      skipped,
    });
  };
}
