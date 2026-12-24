// Shared browser/server contract for optional Meta measurement.
// Nothing here runs or is stored without the account holder's recorded
// consent (fn_ads_choice, version ads-v2). No email, name, phone, health
// data or free-form URL ever enters this contract: only validated UTM
// slugs and the Meta click/browser identifiers (_fbc/_fbp).
export type Campaign = {
  utm_source: string | null;
  utm_medium: string | null;
  campaign: string | null;
  creative: string | null;
  utm_term: string | null;
  fbc: string | null;
  fbp: string | null;
};

const slug = (value: string | null) => {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  return /^[a-z0-9_-]{1,80}$/.test(normalized) ? normalized : null;
};

export const validFbc = (value: unknown): value is string =>
  typeof value === "string" && /^fb\.1\.\d{13}\.[A-Za-z0-9_-]{1,250}$/.test(value);

export const validFbp = (value: unknown): value is string =>
  typeof value === "string" && /^fb\.1\.\d{13}\.[A-Za-z0-9_-]{1,64}$/.test(value);

// Capture attribution from the current URL plus first-party cookies.
// Returns null without consent, and null when there is nothing to attach
// (no UTM, no click id and no browser id), so organic visits with no
// consent or no identifiers never create an attribution row.
export function campaignFromSearch(
  allowed: boolean,
  search: string,
  now: number,
  cookies?: { fbc?: string | null; fbp?: string | null },
): Campaign | null {
  if (!allowed) return null;
  const query = new URLSearchParams(search);
  const click = query.get("fbclid");
  const cookieFbc = cookies?.fbc;
  const cookieFbp = cookies?.fbp;
  const fbc = click && /^[A-Za-z0-9_-]{1,250}$/.test(click)
    ? `fb.1.${now}.${click}`
    : validFbc(cookieFbc) ? cookieFbc : null;
  const attribution: Campaign = {
    utm_source: slug(query.get("utm_source")),
    utm_medium: slug(query.get("utm_medium")),
    campaign: slug(query.get("utm_campaign")),
    creative: slug(query.get("utm_content")),
    utm_term: slug(query.get("utm_term")),
    fbc,
    fbp: validFbp(cookieFbp) ? cookieFbp : null,
  };
  return Object.values(attribution).some((value) => value !== null) ? attribution : null;
}

// Merge a freshly captured attribution over a persisted one: fresh UTM /
// click values win, a stored browser id survives a visit without cookies.
export function mergeAttribution(stored: Campaign | null, fresh: Campaign | null): Campaign | null {
  if (!stored) return fresh;
  if (!fresh) return stored;
  const merged: Campaign = {
    utm_source: fresh.utm_source ?? stored.utm_source,
    utm_medium: fresh.utm_medium ?? stored.utm_medium,
    campaign: fresh.campaign ?? stored.campaign,
    creative: fresh.creative ?? stored.creative,
    utm_term: fresh.utm_term ?? stored.utm_term,
    fbc: fresh.fbc ?? stored.fbc,
    fbp: fresh.fbp ?? stored.fbp,
  };
  return Object.values(merged).some((value) => value !== null) ? merged : null;
}

const LEGACY_EVENT_ORIGIN = "https://ninefitpro.lovable.app";

// HTTPS origin only (no path/query/credentials), so a configured own
// domain can replace the legacy host without hardcoding a new domain.
export function validEventOrigin(value: unknown): value is string {
  return typeof value === "string" &&
    /^https:\/\/[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(:\d{1,5})?$/.test(value);
}

export function saleEvent(row: {
  event_id: string;
  period: string;
  amount_cents: number;
  paid_at: string;
  fbc?: string | null;
  fbp?: string | null;
  event_origin?: string | null;
}) {
  const fbc = validFbc(row.fbc) ? row.fbc : null;
  const fbp = validFbp(row.fbp) ? row.fbp : null;
  const origin = row.event_origin == null || row.event_origin === ""
    ? LEGACY_EVENT_ORIGIN
    : validEventOrigin(row.event_origin) ? row.event_origin : null;
  if (!/^purchase-[a-f0-9-]{36}$/.test(row.event_id) || !["basic", "annual"].includes(row.period)
      || !Number.isSafeInteger(row.amount_cents) || row.amount_cents <= 0 || !Number.isFinite(Date.parse(row.paid_at))
      || (!fbc && !fbp) || !origin) throw new Error("invalid_event");
  return {
    event_name: "Purchase", event_time: Math.floor(Date.parse(row.paid_at) / 1000),
    event_id: row.event_id, action_source: "website",
    event_source_url: origin + "/9fit/checkout/" + row.period,
    user_data: { ...(fbc ? { fbc } : {}), ...(fbp ? { fbp } : {}) },
    custom_data: { currency: "BRL", value: row.amount_cents / 100, content_ids: [row.period] },
  };
}
