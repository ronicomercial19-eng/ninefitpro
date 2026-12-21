export type Campaign = { campaign: string; creative: string | null; fbc: string | null };
const slug = (value: string | null) => value && /^[a-z0-9_-]{1,80}$/.test(value) ? value : null;

export function campaignFromSearch(allowed: boolean, search: string, now: number): Campaign | null {
  if (!allowed) return null;
  const query = new URLSearchParams(search);
  if (query.get("utm_source") !== "meta" || query.get("utm_medium") !== "paid_social") return null;
  const campaign = slug(query.get("utm_campaign"));
  if (!campaign) return null;
  const click = query.get("fbclid");
  return {
    campaign, creative: slug(query.get("utm_content")),
    fbc: click && /^[A-Za-z0-9_-]{1,250}$/.test(click) ? `fb.1.${now}.${click}` : null,
  };
}

export function saleEvent(row: { event_id: string; period: string; amount_cents: number; paid_at: string; fbc: string }) {
  if (!/^purchase-[a-f0-9-]{36}$/.test(row.event_id) || !["basic","annual"].includes(row.period)
      || !Number.isSafeInteger(row.amount_cents) || row.amount_cents <= 0 || !Number.isFinite(Date.parse(row.paid_at))
      || !/^fb\.1\.\d{13}\.[a-zA-Z0-9_-]{1,250}$/.test(row.fbc)) throw new Error("invalid_event");
  return {
    event_name: "Purchase", event_time: Math.floor(Date.parse(row.paid_at)/1000),
    event_id: row.event_id, action_source: "website",
    event_source_url: "https://ninefitpro.lovable.app/9fit/checkout/" + row.period,
    user_data: { fbc: row.fbc },
    custom_data: { currency: "BRL", value: row.amount_cents / 100, content_ids: [row.period] },
  };
}
