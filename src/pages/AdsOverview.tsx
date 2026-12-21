import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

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
