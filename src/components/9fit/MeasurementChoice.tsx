import { sendPixel, type StudentPlan } from "@/lib/metaPixel";
import { useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { campaignFromSearch, type Campaign } from "../../../supabase/functions/_shared/adsContract";
import { adsRevokedKey, browserLocalStorage, clearAdsRevokedLocally, isAdsRevokedLocally, markAdsRevokedLocally } from "@/lib/userScopedStorage";

const enabled = import.meta.env.VITE_ADS_MEASUREMENT === "true";
let session: { owner: string; campaign: Campaign | null } | undefined;
let confirmedOwner: string | undefined;
export function recordCheckout(owner:string, requestId:string, plan:StudentPlan) {
  sendPixel(enabled && confirmedOwner === owner && session?.owner === owner, "InitiateCheckout", "initiate-" + requestId, plan);
}
export async function recordPaidOrder(owner:string, orderId:string, plan:StudentPlan) {
  if (!enabled || import.meta.env.VITE_META_PIXEL_ENABLED !== "true") return;
  try {
    const choice = await supabase.rpc("fn_ads_choice" as never);
    const { data } = await supabase.auth.getSession();
    // Veto local da própria conta: retirada neste aparelho ainda não
    // confirmada no servidor também bloqueia o Purchase.
    if (!choice.error && choice.data === true && data.session?.user.id === owner && !isAdsRevokedLocally(browserLocalStorage(), owner))
      sendPixel(true, "Purchase", "purchase-" + orderId, plan);
  } catch { /* Measurement cannot block payment confirmation. */ }
}
export function checkoutAttribution(owner: string) {
  return enabled && confirmedOwner === owner && session?.owner === owner ? session.campaign : undefined;
}

export function MeasurementChoice() {
  const { user } = useAuth();
  if (!enabled || !user) return null;
  return <Choice key={user.id} owner={user.id} />;
}

function Choice({owner}: {owner:string}) {
  const location = useLocation();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [adult, setAdult] = useState(false);
  useEffect(() => {
    let current = true;
    confirmedOwner = undefined;
    if (session?.owner !== owner) session = undefined;
    setBusy(true);
    void supabase.rpc("fn_ads_choice" as never).then(({ data, error }) => {
      if (!current) return;
      setBusy(false);
      setError(!!error);
      if (error || data !== true) session = undefined;
      // Servidor é canônico, mas a retirada feita NESTE aparelho (marcador
      // isolado por conta) veta a medição até aceitar de novo aqui — é a
      // leitura que faltava: antes o marcador só era ouvido via evento de
      // outra aba e nunca na abertura.
      if (!error) {
        const locallyRevoked = isAdsRevokedLocally(browserLocalStorage(), owner);
        if (locallyRevoked) session = undefined;
        setAllowed(data === true && !locallyRevoked ? true : data === false || locallyRevoked ? false : null);
      }
    });
    return () => { current = false; };
  }, [owner]);
  useEffect(() => {
    if (!allowed) return;
    confirmedOwner = owner;
    const campaign = campaignFromSearch(true, window.location.search, Date.now());
    session = {owner, campaign: campaign ?? (session?.owner === owner ? session.campaign : null)};
    const plan = location.pathname === "/9fit/checkout/basic" ? "basic" :
      location.pathname === "/9fit/checkout/annual" ? "annual" : undefined;
    if (plan || location.pathname === "/9fit/planos") {
      const visit = Math.floor(performance.timeOrigin) + "-" + location.key;
      sendPixel(true, "PageView", "page-" + visit);
      sendPixel(true, "ViewContent", "view-" + visit, plan);
    }
    const clear = (e:StorageEvent) => {
      // Só a retirada da PRÓPRIA conta nesta aba/na outra derruba a medição;
      // marcador de outra conta no mesmo aparelho não afeta esta.
      if (e.key === adsRevokedKey(owner) && e.newValue) { setAllowed(false); session = undefined; }
    };
    window.addEventListener("storage",clear);
    return () => { confirmedOwner = undefined; window.removeEventListener("storage",clear); };
  }, [allowed, owner, location.key, location.pathname]);
  async function save(value:boolean) {
    if (busy || (value && !adult)) return;
    session = undefined;
    setBusy(true);
    setError(false);
    if (!value) {
      setAllowed(false);
      markAdsRevokedLocally(browserLocalStorage(), owner);
    }
    try {
      const result = await supabase.rpc("fn_ads_choice" as never, { p_accept: value } as never);
      if (result.error || result.data !== value) throw new Error();
      // Aceite confirmado limpa o veto local da própria conta.
      if (value) clearAdsRevokedLocally(browserLocalStorage(), owner);
      setAllowed(value);
    } catch { setAllowed(null); setError(true); }
    finally { setBusy(false); }
  }
  return <section className="my-4 space-y-3 rounded-2xl border border-border bg-card p-4 text-sm">
    <h2 className="font-semibold">Privacidade dos anúncios</h2>
    <p>Você pode comprar sem aceitar. Com sua autorização, vinculamos a campanha e o identificador de clique ao pedido e podemos informar à Meta visitas a planos, início de compra, identificador de evento, plano, valor e data da compra. O navegador pode transmitir IP e cookies à Meta. Não enviamos treinos, avaliações ou medidas.</p>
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
