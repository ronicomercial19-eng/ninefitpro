/**
 * Analytics do funil landing → Diagnóstico → checkout, com denominador.
 *
 * Desenho (ver docs/ANALYTICS_FUNIL.md):
 * - Só contagem agregada diária por etapa/origem no servidor
 *   (private.funnel_daily_counts via fn_funnel_hit). Nenhum identificador:
 *   sem user_id, sem sessão, sem IP, sem user-agent, sem UTM/fbclid.
 *   Por isso não depende do consentimento de anúncios (ads-v1/v2, PR #201),
 *   que continua dono de pixel/CAPI/UTM — aqui nada disso é duplicado.
 * - No aparelho, cada etapa conta no máximo 1× por sessão do navegador
 *   (sessionStorage), então o denominador é "sessões que chegaram à etapa",
 *   não pageviews brutos. Refresh não infla.
 * - Do Not Track ligado = não conta.
 * - Fire-and-forget: falha de medição nunca bloqueia navegação/compra.
 *   InitiateCheckout/Purchase seguem só no pixel consentido existente
 *   (MeasurementChoice/recordCheckout), sem duplicar aqui.
 */

export const FUNNEL_STAGES = [
  "landing_view",
  "diagnostico_start",
  "diagnostico_complete",
  "buy_click",
  "checkout_view",
] as const;
export type FunnelStage = (typeof FUNNEL_STAGES)[number];

export const FUNNEL_SOURCES = ["landing", "treinar", "diagnostico", "checkout"] as const;
export type FunnelSource = (typeof FUNNEL_SOURCES)[number];

export const FUNNEL_STAGE_LABELS: Record<FunnelStage, string> = {
  landing_view: "Visita à landing",
  diagnostico_start: "Início do Diagnóstico",
  diagnostico_complete: "Diagnóstico concluído (resultado)",
  buy_click: "Clique em comprar / escolher plano",
  checkout_view: "Chegou ao checkout",
};

export function isFunnelStage(value: string): value is FunnelStage {
  return (FUNNEL_STAGES as readonly string[]).includes(value);
}

export function isFunnelSource(value: string): value is FunnelSource {
  return (FUNNEL_SOURCES as readonly string[]).includes(value);
}

export function funnelDedupeKey(stage: FunnelStage, source: FunnelSource): string {
  return `9fit:funnel:${stage}:${source}`;
}

export type FunnelRow = { stage: string; source: string; hits: number };

/** Ratios require a valid denominator and a numerator within that denominator. */
export function funnelRate(numerator: number, denominator: number): number | null {
  return Number.isFinite(numerator) && Number.isFinite(denominator) && numerator >= 0 && denominator > 0 && numerator <= denominator ? Math.round(numerator / denominator * 1000) / 10 : null;
}
/** Independent stage counts are not a matched cohort; incompatible totals have no conversion rate. */
export function funnelSummary(rows: FunnelRow[]) {
  const totals = new Map<FunnelStage, number>(FUNNEL_STAGES.map((s) => [s, 0]));
  for (const row of rows) {
    if (isFunnelStage(row.stage)) totals.set(row.stage, (totals.get(row.stage) ?? 0) + (Number.isFinite(row.hits) && row.hits >= 0 ? row.hits : 0));
  }
  const landing = totals.get("landing_view") ?? 0;
  return FUNNEL_STAGES.map((stage, i) => {
    const hits = totals.get(stage) ?? 0;
    const previous = i === 0 ? null : totals.get(FUNNEL_STAGES[i - 1]) ?? 0;
    return {
      stage,
      label: FUNNEL_STAGE_LABELS[stage],
      hits,
      /** % da etapa anterior; null sem denominador (nunca inventa taxa). */
      fromPreviousPct: previous === null ? null : funnelRate(hits, previous),
      /** % das visitas à landing; null sem denominador. */
      fromLandingPct: funnelRate(hits, landing),
    };
  });
}

export function trackFunnel(stage: FunnelStage, source: FunnelSource): void {
  try {
    if (typeof navigator !== "undefined" && navigator.doNotTrack === "1") return;
    const key = funnelDedupeKey(stage, source);
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch { /* sem storage: conta mesmo assim, no máximo 1× por montagem */ }
    void import("@/integrations/supabase/client")
      .then(({ supabase }) => supabase.rpc("fn_funnel_hit" as never, { p_stage: stage, p_source: source } as never))
      .catch(() => { /* medição nunca bloqueia a porta */ });
  } catch { /* idem */ }
}
