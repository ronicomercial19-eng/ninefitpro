import { MeasurementChoice, checkoutAttribution, recordCheckout } from "@/components/9fit/MeasurementChoice";
import { useCallback, useEffect, useRef, useState } from 'react';
import { trackFunnel } from "@/lib/funnelAnalytics";
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { COMMERCIAL_PLANS } from '@/config/commercialOffer';
import { paymentOperation } from '@/services/infinitepayCheckout';
import { rememberPayment } from '@/lib/paymentReturn';
import { entryStorage, rememberPlan } from '@/lib/customerEntry';
import { AppSupport } from '@/components/9fit/AppSupport';
import { checkoutUrl } from '@/lib/infinitepayUrl';
import { usePaidAccess } from '@/hooks/usePaidAccess';
import { BillingCard, BillingShell } from '@/components/9fit/BillingShell';
import { CHECKOUT_POLL_MS, checkoutPollDecision } from '@/lib/checkoutHandoff';
import { closeCheckoutInsideApp, openCheckoutInsideApp } from '@/lib/checkoutInsideApp';

export function PurchaseCheckout({ period }: { period: 'basic'|'annual' }) {
  const { user, loading } = useAuth(), navigate = useNavigate();
  const { state } = useLocation();
  const fromDiagnostico = period === "basic" && state?.origin === "diagnostico";
  // Chegada ao checkout no denominador agregado. InitiateCheckout continua
  // só no pixel consentido (recordCheckout), sem duplicar aqui.
  useEffect(() => { trackFunnel("checkout_view", fromDiagnostico ? "diagnostico" : "checkout"); }, [fromDiagnostico]);
  const access = usePaidAccess();
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  // Checkout abre ali dentro do app (browser interno nativo ou mesma janela
  // no web/PWA), nunca nova aba/iframe. Esta tela confere o pedido já
  // vinculado à conta e só libera com `paid`. Ver docs/infinitepay-*.
  const [ready, setReady] = useState<{ url: string; orderId: string } | null>(null);
  const [checking, setChecking] = useState(false), [opening, setOpening] = useState(false);
  const [wait, setWait] = useState<'waiting'|'manual'|'review'>('waiting');
  const request = useRef(''), generation = useRef(0), attempts = useRef(0), checkingRef = useRef(false);
  const readyRef = useRef<{ url: string; orderId: string } | null>(null);
  useEffect(() => {
    generation.current++; request.current = ''; attempts.current = 0; readyRef.current = null; setError(''); setBusy(false); setOpening(false); setReady(null); setWait('waiting');
    if (user) { try { request.current = sessionStorage.getItem(`9fit:checkout-request:${user.id}:${period}`) || ''; } catch { /* Optional. */ } }
    return () => { generation.current++; };
  }, [user?.id, period]);
  const plan = COMMERCIAL_PLANS.find(p => p.id === period)!;
  async function start() {
    if (!user || busy || access.isPending || access.isError || access.allowed) return;
    const revision = generation.current;
    setBusy(true); setError('');
    try {
      if (!request.current) request.current = crypto.randomUUID();
      try { sessionStorage.setItem(`9fit:checkout-request:${user.id}:${period}`, request.current); } catch { /* Retry remains stable in this view. */ }
      const result = await paymentOperation({ action: 'create', period, request_id: request.current, attribution: checkoutAttribution(user.id) });
      if (revision !== generation.current) return;
      if (!result.order_id) throw new Error('Não foi possível identificar seu pedido.');
      rememberPayment({ order_nsu: result.order_id });
      if (result.status === 'paid') { try { sessionStorage.removeItem(`9fit:checkout-request:${user.id}:${period}`); } catch { /* Optional. */ } navigate('/9fit/pagamento/retorno'); return; }
      const destination = checkoutUrl(result.url);
      recordCheckout(user.id, request.current, period);
      attempts.current = 0; setWait('waiting');
      readyRef.current = { url: destination, orderId: result.order_id };
      setReady(readyRef.current);
      await openInside(destination);
    } catch (e) { if (revision === generation.current) setError((e as Error)?.message || 'Não foi possível iniciar o pagamento. Nenhuma cobrança foi feita. Tente novamente.'); }
    finally { if (revision === generation.current) setBusy(false); }
  }
  const checkStatus = useCallback(async (manual = false) => {
    const current = readyRef.current;
    if (!current || !user || checkingRef.current) return;
    const revision = generation.current;
    checkingRef.current = true; setChecking(true); attempts.current += 1;
    try {
      const result = await paymentOperation({ action: 'status', order_nsu: current.orderId });
      if (revision !== generation.current) return;
      const decision = checkoutPollDecision(result.status, attempts.current);
      if (decision === 'paid') {
        try { sessionStorage.removeItem(`9fit:checkout-request:${user.id}:${period}`); } catch { /* Optional. */ }
        window.dispatchEvent(new Event('9fit:access-updated'));
        await closeCheckoutInsideApp();
        navigate('/9fit/pagamento/retorno');
      } else if (decision === 'stop-review') setWait('review');
      else if (decision === 'stop-manual' && !manual) setWait('manual');
      else if (manual) setError('Ainda não recebemos a confirmação. Se você já pagou, aguarde alguns instantes e confira de novo — não pague outra vez.');
    } catch (e) {
      if (revision === generation.current) { if (checkoutPollDecision(undefined, attempts.current) === 'stop-manual' && !manual) setWait('manual'); if (manual) setError((e as Error)?.message || 'Não foi possível conferir agora. Não pague outra vez.'); }
    } finally { checkingRef.current = false; if (revision === generation.current) setChecking(false); }
  }, [user, period, navigate]);
  useEffect(() => {
    if (!ready || wait !== 'waiting') return;
    const timer = setTimeout(() => void checkStatus(), CHECKOUT_POLL_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') void checkStatus(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [ready, wait, checking, checkStatus]);
  async function openInside(url: string) {
    setOpening(true); setError('');
    try { await openCheckoutInsideApp(url, () => void checkStatus()); }
    catch { setError('Não foi possível abrir o pagamento aqui no app. Toque em "Abrir pagamento aqui no app" para tentar de novo — nenhum novo pedido será criado.'); }
    finally { setOpening(false); }
  }
  return <BillingShell step="checkout" title="Confirme seu acesso" backTo={fromDiagnostico ? "/whatsapp-redirect" : "/9fit/planos"} backLabel={fromDiagnostico ? "Voltar ao resultado" : "Voltar aos planos"}>
    <div className="space-y-4">
      <BillingCard>
        <div className="flex items-start justify-between gap-4">
          <div><p className="text-label">Resumo do pedido</p><h2 className="mt-1 font-display text-2xl">{plan.name}</h2><p className="mt-1 text-sm text-muted-foreground">{period === 'basic' ? '1 mês de acesso' : '12 meses de acesso'}</p></div>
          <p className="font-data text-2xl font-bold text-primary">{plan.price}</p>
        </div>
        <div className="mt-5 grid gap-2 border-t border-white/[0.08] pt-4 text-sm text-muted-foreground"><p>Pagamento único, sem renovação automática.</p><p>O acesso é liberado depois da confirmação do provedor.</p></div>
      </BillingCard>
      <MeasurementChoice />
      <BillingCard className="space-y-4">
        {loading ? <p role="status" className="text-sm text-muted-foreground">Carregando sua conta…</p> : !user ? <>
          <div><h2 className="font-display text-xl">Vincule o pagamento à sua conta</h2><p className="mt-1 text-sm text-muted-foreground">Use sua conta para receber o acesso automaticamente após a confirmação. O plano escolhido fica salvo enquanto você entra.</p></div>
          <Link onClick={() => rememberPlan(entryStorage(), period)} className="block rounded-xl bg-primary p-4 text-center font-semibold text-primary-foreground transition hover:brightness-110" to="/auth?entry=purchase">Entrar ou criar conta <span aria-hidden>→</span></Link>
        </> : access.isPending ? <p role="status" className="text-sm text-muted-foreground">Conferindo se sua conta já tem acesso…</p> : access.isError ? <div role="alert" className="space-y-2"><p>Não foi possível conferir seu acesso. Nenhum pagamento foi iniciado.</p><button className="text-primary underline" onClick={() => void access.refetch()}>Tentar novamente</button></div> : access.allowed ? <div role="status" className="space-y-3"><h2 className="font-display text-xl">Seu acesso já está ativo</h2><p>Não é necessário comprar outro plano para continuar.</p><Link className="block rounded-xl bg-primary p-4 text-center font-semibold text-primary-foreground" to="/9fit/entrada">Continuar para o app</Link></div> : <>
          {ready ? <>
            <div><h2 className="font-display text-xl">Pagamento aqui no app</h2><p className="mt-1 text-sm text-muted-foreground">O checkout da InfinitePay abre <strong className="text-foreground">dentro do app</strong>, sem nova aba. Ao concluir, você volta para a confirmação e o acesso da conta <strong className="text-foreground">{user.email}</strong> libera assim que o provedor confirmar.</p></div>
            <button disabled={opening} onClick={() => void openInside(ready.url)} className="w-full rounded-xl bg-primary p-4 font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50">{opening ? 'Abrindo pagamento…' : 'Abrir pagamento aqui no app'} <span aria-hidden>→</span></button>
            <button disabled={checking} onClick={() => { setError(''); void checkStatus(true); }} className="w-full rounded-xl border border-primary/30 px-4 py-3 text-sm font-semibold text-primary transition hover:bg-primary/10 disabled:opacity-50">{checking ? 'Conferindo…' : 'Já paguei — conferir agora'}</button>
            <p role="status" className="text-sm text-muted-foreground">{wait === 'review' ? 'Não encontramos a confirmação vinculada a esta conta. Fale com o suporte abaixo e não pague novamente.' : wait === 'manual' ? 'Ainda aguardamos a confirmação do provedor. Confira de novo em alguns instantes — não pague outra vez.' : 'Aguardando a confirmação do pagamento…'}</p>
          </> : <>
            <div><h2 className="font-display text-xl">Tudo certo para continuar?</h2><p className="mt-1 text-sm text-muted-foreground">O acesso será vinculado à conta <strong className="text-foreground">{user.email}</strong>.</p></div>
            <button disabled={busy} onClick={() => void start()} className="w-full rounded-xl bg-primary p-4 font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50">{busy ? 'Abrindo pagamento aqui no app…' : 'Pagar aqui no app'} <span aria-hidden>→</span></button>
          </>}
          {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-red-200">{error}</p>}
        </>}
      </BillingCard>
      <p className="text-center text-xs text-muted-foreground">O pagamento (Pix ou cartão) abre dentro do app, na página segura da InfinitePay. Você volta para a confirmação e o acesso libera automaticamente após a confirmação.</p>
      <AppSupport />
    </div>
  </BillingShell>;
}
