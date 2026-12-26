import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { funnelSummary, type FunnelRow } from "@/lib/funnelAnalytics";

type Snapshot = { campaign: string; spend_cents: number; impressions: number; clicks: number; checkouts: number; purchases: number };
type Report = { entries: Snapshot[]; orders: { paid: number; revenue_cents: number } };
const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fields = [["spend", "Gasto em R$"], ["impressions", "Impressões"], ["clicks", "Cliques"], ["checkouts", "Inícios de checkout"], ["purchases", "Compras na Meta"]] as const;
const input = "mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground";

async function overview(day: string, entry?: Snapshot): Promise<Report> {
  const { data, error } = await supabase.rpc("fn_ads_overview" as never, { p_day: day, p_entry: entry ?? null } as never);
  if (error || !data) throw new Error(error?.code === "23505" ? "Esta campanha já foi registrada nessa data." : "Não foi possível confirmar os dados. Verifique o acesso e tente novamente.");
  return data as Report;
}

type FunnelReport = { rows: FunnelRow[]; paid: number };

/** Funil com denominador: visitas → Diagnóstico → clique → checkout → pago.
 *  Contagem agregada sem identificador (docs/ANALYTICS_FUNIL.md). */
function FunnelOverview() {
  const [days, setDays] = useState(7);
  const report = useQuery({
    queryKey: ["funnel-overview", days],
    queryFn: async (): Promise<FunnelReport> => {
      const fmt = (d: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(d);
      const to = new Date();
      const from = new Date(to.getTime() - (days - 1) * 86400000);
      const { data, error } = await supabase.rpc("fn_funnel_overview" as never, { p_from: fmt(from), p_to: fmt(to) } as never);
      if (error || !data) throw new Error("Não foi possível consultar o funil. A migration do funil já foi aplicada?");
      return data as FunnelReport;
    },
    retry: false,
  });
  const summary = report.data ? funnelSummary(report.data.rows) : [];
  const landing = summary[0]?.hits ?? 0;
  const paid = report.data?.paid ?? 0;
  return <section className="rounded-2xl border border-border bg-card p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl">Funil — visitas até o checkout</h2>
      <div className="flex gap-2" role="group" aria-label="Período do funil">
        {[7, 30].map((d) => <button key={d} onClick={() => setDays(d)} aria-pressed={days === d}
          className={`rounded-lg border px-3 py-1.5 ${days === d ? "bg-primary text-primary-foreground" : "border-border"}`}>{d} dias</button>)}
      </div>
    </div>
    <p className="mt-1 text-sm text-muted-foreground">Sessões por etapa (1× por sessão), contagem agregada sem identificar ninguém. Pago = pedidos confirmados de todas as origens no período. As etapas são contagens independentes; quando o numerador excede a base, a taxa não é comparável e aparece como —.</p>
    {report.isError ? <p role="alert" className="mt-3">{report.error.message}</p>
    : !report.data ? <p role="status" className="mt-3">Consultando funil…</p>
    : <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr className="border-b border-border text-muted-foreground">
          <th className="py-2 pr-3 font-medium">Etapa</th><th className="py-2 pr-3 font-medium">Sessões</th>
          <th className="py-2 pr-3 font-medium">Razão com etapa anterior</th><th className="py-2 font-medium">Razão com visitas</th></tr></thead>
        <tbody>
          {summary.map((row) => <tr key={row.stage} className="border-b border-border/50">
            <td className="py-2 pr-3">{row.label}</td>
            <td className="py-2 pr-3 tabular-nums">{row.hits}</td>
            <td className="py-2 pr-3 tabular-nums">{row.fromPreviousPct === null ? "—" : `${row.fromPreviousPct}%`}</td>
            <td className="py-2 tabular-nums">{row.fromLandingPct === null ? "—" : `${row.fromLandingPct}%`}</td></tr>)}
          <tr><td className="py-2 pr-3 font-medium">Pago confirmado</td>
            <td className="py-2 pr-3 tabular-nums">{paid}</td><td className="py-2 pr-3">—</td>
            <td className="py-2 tabular-nums">{"—"}</td></tr>
        </tbody></table></div>}
  </section>;
}

export default function AdsOverview() {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const [day, setDay] = useState(today);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const { user } = useAuth();
  const client = useQueryClient();
  const queryKey = ["ads-overview", user?.id, day];
  const report = useQuery({ queryKey, queryFn: () => overview(day), enabled: !!user && !!day, retry: false });
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!day || busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const number = (key: string) => Number(values.get(key));
    setBusy(true);
    setNotice("");
    try {
      await client.cancelQueries({ queryKey });
      const result = await overview(day, {
        campaign: String(values.get("campaign")).trim(), spend_cents: Math.round(number("spend") * 100),
        impressions: number("impressions"), clicks: number("clicks"), checkouts: number("checkouts"), purchases: number("purchases"),
      });
      client.setQueryData(queryKey, result);
      form.reset();
      setNotice("Campanha registrada.");
    } catch (e) { setNotice((e as Error).message); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto max-w-5xl space-y-6 p-5">
    <h1 className="nine-core-title">Anúncios</h1>
    <FunnelOverview />
    <label className="block max-w-xs text-sm">Dia em São Paulo
      <input className={input} type="date" max={today} value={day} disabled={busy} onChange={e => { setDay(e.target.value); setNotice(""); }} />
    </label>
    {!day ? <p>Selecione uma data.</p> : report.isError ? <p role="alert">{report.error.message} <button className="underline" onClick={() => void report.refetch()}>Atualizar</button></p> :
    !report.data ? <p role="status">Consultando vendas…</p> : <>
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2>9FIT PRO · vendas confirmadas de todas as origens</h2>
        <p className="my-2 text-3xl font-semibold tabular-nums">{money(report.data.orders.revenue_cents)}</p>
        <p>{report.data.orders.paid} pedidos pagos com acesso vinculado</p>
        <p className="mt-2 text-sm text-muted-foreground">Este total inclui vendas orgânicas. A atribuição da Meta pode seguir outras datas.</p>
      </section>
      <h2 className="text-xl">Campanhas informadas manualmente</h2>
      {!report.data.entries.length && <p>Nenhuma campanha registrada neste dia.</p>}
      {report.data.entries.map(row => <article key={row.campaign} className="rounded-2xl border p-4">
        <h3 className="break-all font-semibold">{row.campaign}</h3>
        <p>{money(row.spend_cents)} · {row.impressions} impressões · {row.clicks} cliques</p>
        <p>{row.checkouts} inícios de checkout · {row.purchases} compras na Meta</p>
        <p>Custo por compra na Meta {row.purchases ? money(row.spend_cents / row.purchases) : "—"}</p>
        {row.spend_cents > 0 && !row.purchases && <p className="text-amber-300">Gasto sem compra informada pela Meta.</p>}
      </article>)}
      <form onSubmit={save} className="grid gap-4 rounded-2xl border p-5 sm:grid-cols-2">
        <h2 className="text-xl sm:col-span-2">Registrar totais do dia</h2>
        <label>Identificador da campanha<input name="campaign" className={input} required maxLength={80} pattern="[a-zA-Z0-9_\-]+" /></label>
        {fields.map(([name, label]) => <label key={name}>{label}<input name={name} type="number" className={input} required min="0" step={name === "spend" ? "0.01" : "1"} /></label>)}
        <button disabled={busy} className="rounded-xl bg-primary p-3 text-primary-foreground">{busy ? "Registrando…" : "Salvar campanha"}</button>
        <p role="status">{notice}</p>
      </form>
    </>}
  </main>;
}
