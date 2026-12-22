import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { goBackOrHome } from "@/lib/ninefitNavigation";
import { ArrowLeft, ExternalLink, MessageCircle, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { safeExternalAppUrl } from "@/lib/externalApps";
import { getEmbeddedApp } from "@/data/ecosystemApps";
import { COMMERCIAL_PLANS, commercialPlanHref } from "@/config/commercialOffer";
import { useEffect, useState } from "react";

export default function NineFitNativeSystem() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const appKey = params.get("app") ?? "fitness-place";
  const app = getEmbeddedApp(appKey);
  if (appKey === "staff") return <Navigate to="/9fit/staff" replace />;
  if (!app) return <div className="p-6"><p>Módulo não encontrado.</p><Link to="/9fit/hub">Voltar ao início</Link></div>;

  // Sem URL nativa ainda → mostra fallback operacional + WhatsApp
  const externalUrl = safeExternalAppUrl(app.url);
  const showFallback = !externalUrl;
  // Loja/iframe externo: carregamento e falha visíveis, nunca tela muda.
  const [frameAttempt, setFrameAttempt] = useState(0);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [frameSlow, setFrameSlow] = useState(false);
  useEffect(() => {
    setFrameLoaded(false); setFrameSlow(false);
    if (!externalUrl) return;
    const timer = window.setTimeout(() => setFrameSlow(true), 12000);
    return () => window.clearTimeout(timer);
  }, [externalUrl, frameAttempt]);

  return (
    <div className="fixed inset-0 bg-background flex flex-col z-50">
      <header className="flex items-center gap-3 px-4 py-3 border-b border-primary/30 bg-black/80">
        <button onClick={() => goBackOrHome(navigate)} aria-label="Voltar ao 9FIT" className="min-h-11 rounded-xl border border-white/15 px-3 flex items-center gap-2 text-xs">
          <ArrowLeft className="w-4 h-4 text-foreground" />Voltar
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] uppercase tracking-widest text-primary font-bold">9FIT / Serviço parceiro</p>
          <p className="font-display text-sm truncate">{app.label}</p>
        </div>
        {externalUrl && (
          <a href={externalUrl ?? undefined} target="_blank" rel="noreferrer"
            aria-label={`Abrir ${app.label} em nova aba`} className="w-11 h-11 rounded-xl border border-primary/40 grid place-items-center text-primary">
            <ExternalLink className="w-4 h-4" />
          </a>
        )}
      </header>

      {appKey === "store" && (
        <section className="space-y-3 border-b border-primary/20 bg-card px-4 py-4" aria-label="Loja 9FIT">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-xl font-bold">Loja 9FIT</h1>
              <p className="text-sm text-muted-foreground">Produtos e checkout ficam na loja oficial externa. Se o catálogo aparecer vazio ou o pagamento não abrir, isso é da loja — recarregue abaixo ou abra em nova aba; nada é cobrado sem você confirmar no provedor.</p>
            </div>
            <a href="https://ninefit.lovable.app" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground">Comprar na loja oficial <ExternalLink size={16} /></a>
          </div>
          <div className="flex flex-wrap gap-2">
            {COMMERCIAL_PLANS.map((plan) => (
              <Link key={plan.id} to={commercialPlanHref(plan)} className="inline-flex min-h-11 items-center rounded-xl border border-primary/40 px-4 py-2 text-sm font-semibold text-primary">
                {plan.name} · {plan.price}{plan.period}
              </Link>
            ))}
            <span className="self-center text-xs text-muted-foreground">Plano do app é comprado aqui dentro, com preço confirmado antes do pagamento.</span>
          </div>
        </section>
      )}

      <p className="px-4 py-2 text-xs text-muted-foreground">Você está na interface oficial deste serviço. Use Voltar para retomar sua rotina no 9FIT. O parceiro pode pedir um acesso próprio; os registros feitos aqui não confirmam atualização no 9FIT.</p>
      {showFallback ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-6 px-8 text-center">
          <div className="w-20 h-20 rounded-full border border-primary/40 grid place-items-center">
            <Sparkles className="w-8 h-8 text-primary" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl">{app.label}</h1>
            <p className="text-sm text-muted-foreground max-w-sm">
              {app.description ?? "Este módulo ainda não tem URL operacional configurada. Use o atendimento para continuar sem perder contexto."}
            </p>
          </div>
          <Link to="/9fit/mensagens" className="text-primary underline">Falar com a equipe no app</Link>
          {app.fallback?.type === "whatsapp" && !!app.fallback.phone && (
            <a
              href={`https://wa.me/${app.fallback.phone}?text=${encodeURIComponent(app.fallback.message)}`}
              target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-primary text-primary-foreground font-semibold px-5 py-3"
            >
              <MessageCircle className="w-4 h-4" /> Falar no WhatsApp
            </a>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs" role="status">
            <span className="text-muted-foreground">
              {frameLoaded
                ? `${app.label} carregado. Confira produto e total antes de pagar.`
                : frameSlow
                  ? `A ${app.label} está demorando ou não respondeu. Recarregue ou abra em nova aba — nenhuma compra foi feita.`
                  : `Carregando ${app.label}…`}
            </span>
            <button type="button" className="min-h-10 font-semibold text-primary underline" onClick={() => setFrameAttempt((v) => v + 1)}>
              Recarregar
            </button>
          </div>
          <iframe
            key={externalUrl + ":" + frameAttempt}
            src={externalUrl!}
            title={app.label}
            className="flex-1 w-full border-0 bg-black"
            allow={app.allow ?? "clipboard-write; fullscreen"}
            onLoad={() => { setFrameLoaded(true); setFrameSlow(false); }}
            onError={() => setFrameSlow(true)}
          />
        </>
      )}
    </div>
  );
}
