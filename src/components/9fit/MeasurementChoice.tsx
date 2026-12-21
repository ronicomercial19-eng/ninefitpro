import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { campaignFromSearch, type Campaign } from "../../../supabase/functions/_shared/adsContract";

const enabled = import.meta.env.VITE_ADS_MEASUREMENT === "true";
let session: { owner: string; campaign: Campaign } | undefined;
export function checkoutAttribution(owner: string) {
  return enabled && session?.owner === owner ? session.campaign : undefined;
}

export function MeasurementChoice() {
  const { user } = useAuth();
  if (!enabled || !user) return null;
  return <Choice key={user.id} owner={user.id} />;
}

function Choice({owner}: {owner:string}) {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [adult, setAdult] = useState(false);
  useEffect(() => {
    let current = true;
    session = undefined;
    setBusy(true);
    void supabase.rpc("fn_ads_choice" as never).then(({ data, error }) => {
      if (!current) return;
      setBusy(false);
      setError(!!error);
      if (!error) setAllowed(data === true ? true : data === false ? false : null);
    });
    return () => { current = false; };
  }, [owner]);
  useEffect(() => {
    if (!allowed) return;
    const campaign = campaignFromSearch(true, window.location.search, Date.now());
    if (campaign) session = {owner, campaign};
  }, [allowed, owner]);
  async function save(value:boolean) {
    if (busy || (value && !adult)) return;
    session = undefined;
    setBusy(true);
    setError(false);
    try {
      const result = await supabase.rpc("fn_ads_choice" as never, { p_accept: value } as never);
      if (result.error || result.data !== value) throw new Error();
      setAllowed(value);
    } catch { setAllowed(null); setError(true); }
    finally { setBusy(false); }
  }
  return <section className="my-4 space-y-3 rounded-2xl border border-border bg-card p-4 text-sm">
    <h2 className="font-semibold">Privacidade dos anúncios</h2>
    <p>Você pode comprar sem aceitar. Com sua autorização, vinculamos a campanha e o identificador de clique ao pedido e podemos informar à Meta o plano, o valor e a data da compra para medir anúncios. Não enviamos treinos, avaliações ou medidas.</p>
    <details><summary className="cursor-pointer underline">Como mudar minha escolha?</summary>
      <p className="mt-2">Volte a Planos para retirar a autorização. Isso remove a atribuição e os envios pendentes. Não desfaz envios anteriores. Registramos sua escolha, data e versão do aviso. Para dúvidas ou exclusão, escreva para 9fit.nine@gmail.com.</p>
    </details>
    <p role="status">{busy ? "Consultando preferência…" : error ? "Não foi possível confirmar a preferência. Tente novamente." : allowed === true ? "Medição autorizada" : allowed === false ? "Medição recusada" : "Medição desativada"}</p>
    {allowed !== true && <label className="flex items-center gap-2"><input type="checkbox" checked={adult} onChange={e=>setAdult(e.target.checked)} />Tenho 18 anos ou mais</label>}
    <div className="flex flex-wrap gap-3">
      <button className="rounded-xl border px-4 py-3" disabled={busy} onClick={()=>void save(false)}>{allowed ? "Retirar autorização" : "Recusar"}</button>
      {!allowed && <button className="rounded-xl border px-4 py-3 disabled:opacity-50" disabled={busy || !adult} onClick={()=>void save(true)}>Aceitar</button>}
    </div>
  </section>;
}
