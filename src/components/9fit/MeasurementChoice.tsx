import { clearFbpCookie, ensureFbpCookie, readCookie, sendPixel, type StudentPlan } from "@/lib/metaPixel";
import { useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { campaignFromSearch, mergeAttribution, type Campaign } from "../../../supabase/functions/_shared/adsContract";
import { adsRevokedKey, browserLocalStorage, clearAdsRevokedLocally, isAdsRevokedLocally, markAdsRevokedLocally } from "@/lib/userScopedStorage";

const enabled = import.meta.env.VITE_ADS_MEASUREMENT === "true";
// Attribution persists only after consent, per account, for 30 days (the
// same window the server keeps attribution_context). It survives login,
// navigation and a closed browser so the order can carry UTM/_fbc/_fbp.
// Refusal or withdrawal deletes it and clears the _fbp cookie we minted.
const ATTRIBUTION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const attributionKey = (owner: string) => `9fit:ads-attribution:${owner}`;
let session: { owner: string; campaign: Campaign | null } | undefined;
let confirmedOwner: string | undefined;

function storedAttribution(owner: string): Campaign | null {
  try {
    const raw = localStorage.getItem(attributionKey(owner));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { captured_at?: unknown; campaign?: Campaign | null };
    if (typeof parsed.captured_at !== "number" || Date.now() - parsed.captured_at > ATTRIBUTION_TTL_MS) {
      localStorage.removeItem(attributionKey(owner));
      return null;
    }
    // Re-validate through the shared contract shape before trusting storage.
    const c = parsed.campaign;
    if (!c || typeof c !== "object") return null;
    const clean: Campaign = {
      utm_source: typeof c.utm_source === "string" ? c.utm_source : null,
      utm_medium: typeof c.utm_medium === "string" ? c.utm_medium : null,
      campaign: typeof c.campaign === "string" ? c.campaign : null,
      creative: typeof c.creative === "string" ? c.creative : null,
      utm_term: typeof c.utm_term === "string" ? c.utm_term : null,
      fbc: typeof c.fbc === "string" ? c.fbc : null,
      fbp: typeof c.fbp === "string" ? c.fbp : null,
    };
    return Object.values(clean).some((value) => value !== null) ? clean : null;
  } catch { return null; }
}

function persistAttribution(owner: string, campaign: Campaign | null) {
  try {
    if (campaign) localStorage.setItem(attributionKey(owner), JSON.stringify({ captured_at: Date.now(), campaign }));
    else localStorage.removeItem(attributionKey(owner));
  } catch { /* optional */ }
}

function forgetAttribution(owner: string) {
  session = undefined;
  persistAttribution(owner, null);
  clearFbpCookie();
}

// Capture only once consent is confirmed: current URL UTM/fbclid plus the
// _fbc cookie, merged over the persisted attribution, with a first-party
// _fbp minted/read at this point and never before.
function captureAttribution(owner: string): Campaign | null {
  const fresh = campaignFromSearch(true, window.location.search, Date.now(), {
    fbc: readCookie("_fbc"),
    fbp: ensureFbpCookie(),
  });
  const merged = mergeAttribution(storedAttribution(owner), fresh);
  persistAttribution(owner, merged);
  return merged;
}

export function recordCheckout(owner:string, requestId:string, plan:StudentPlan) {
  // InitiateCheckout only for a real order attempt, only with consent.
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

const PLAN_SURFACES = ["/9fit/planos", "/9fit/prime", "/9fit/primepass", "/9fit/premium", "/9fit/billing"];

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
    session = {owner, campaign: captureAttribution(owner)};
    const plan = location.pathname === "/9fit/checkout/basic" ? "basic" :
      location.pathname === "/9fit/checkout/annual" ? "annual" : undefined;
    if (plan || PLAN_SURFACES.includes(location.pathname)) {
      const visit = Math.floor(performance.timeOrigin) + "-" + location.key;
      sendPixel(true, "PageView", "page-" + visit);
      sendPixel(true, "ViewContent", "view-" + visit, plan);
    }
    const clear = (e:StorageEvent) => {
      // Só a retirada da PRÓPRIA conta nesta aba/na outra derruba a medição;
      // marcador de outra conta no mesmo aparelho não afeta esta.
      if (e.key === adsRevokedKey(owner) && e.newValue) { setAllowed(false); forgetAttribution(owner); }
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
      // Refuse/withdraw: pixel never loads, stored attribution and the
      // _fbp cookie are deleted locally right away.
      setAllowed(false);
      markAdsRevokedLocally(browserLocalStorage(), owner); forgetAttribution(owner);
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
    <p>Você pode comprar sem aceitar. Com sua autorização, guardamos por até 30 dias a origem da visita (parâmetros UTM da campanha) e os identificadores de clique e de navegador da Meta (_fbc e _fbp), vinculamos essa origem ao pedido e podemos informar à Meta visitas a planos, início de compra, identificador de evento, plano, valor e data da compra. O navegador pode transmitir IP e cookies à Meta. Sem aceitar, nenhum pixel é carregado. Não enviamos treinos, avaliações ou medidas.</p>
    <details><summary className="cursor-pointer underline">Como mudar minha escolha?</summary>
      <p className="mt-2">Volte a Planos para retirar a autorização. Isso apaga a origem guardada neste aparelho, o cookie _fbp e os envios pendentes. Não desfaz envios anteriores. Registramos sua escolha, data e versão do aviso. Para dúvidas ou exclusão, escreva para 9fit.nine@gmail.com.</p>
    </details>
    <p role="status">{busy ? "Consultando preferência…" : error ? "Não foi possível confirmar a preferência. Tente novamente." : allowed === true ? "Medição autorizada" : allowed === false ? "Medição recusada" : "Medição desativada"}</p>
    {allowed !== true && <label className="flex items-center gap-2"><input type="checkbox" checked={adult} onChange={e=>setAdult(e.target.checked)} />Tenho 18 anos ou mais</label>}
    <div className="flex flex-wrap gap-3">
      <button className="rounded-xl border px-4 py-3" disabled={busy} onClick={()=>void save(false)}>{allowed ? "Retirar autorização" : "Recusar"}</button>
      {!allowed && <button className="rounded-xl border px-4 py-3 disabled:opacity-50" disabled={busy || !adult} onClick={()=>void save(true)}>Aceitar</button>}
    </div>
  </section>;
}
