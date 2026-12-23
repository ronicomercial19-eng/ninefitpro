import { MeasurementChoice, checkoutAttribution, recordCheckout } from "@/components/9fit/MeasurementChoice";
import { useCallback, useEffect, useRef, useState } from 'react';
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

export function PurchaseCheckout({ period }: { period: 'basic'|'annual' }) {
  const { user, loading } = useAuth(), navigate = useNavigate();
  const { state } = useLocation();
  const fromDiagnostico = period === "basic" && state?.origin === "diagnostico";
  const access = usePaidAccess();
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  // A InfinitePay não permite embutir o pagamento (iframe/modal) nem devolve
  // Pix/QR por API: o link abre em nova aba e esta tela fica aguardando a
  // confirmação do pedido já vinculado à conta. Ver docs/infinitepay-*.
  const [ready, setReady] = useState<{ url: string; orderId: string } | null>(null);
  const [checking, setChecking] = useState(false), [copied, setCopied] = useState(false);
  const [wait, setWait] = useState<'waiting'|'manual'|'review'>('waiting');
  const request = useRef(''), generation = useRef(0), attempts = useRef(0), checkingRef = useRef(false);
  useEffect(() => {
    generation.current++; request.current = ''; attempts.current = 0; setError(''); setBusy(false); setReady(null); setCopied(false); setWait('waiting');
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
      attempts.current = 0; setWait('waiting'); setCopied(false);
      setReady({ url: destination, orderId: result.order_id });
    } catch (e) { if (revision === generation.current) setError((e as Error)?.message || 'Não foi possível iniciar o pagamento. Nenhuma cobrança foi feita. Tente novamente.'); }
    finally { if (revision === generation.current) setBusy(false); }
  }
  const checkStatus = useCallback(async (manual = false) => {
    if (!ready || !user || checkingRef.current) return;
    const revision = generation.current;
    checkingRef.current = true; setChecking(true); attempts.current += 1;
    try {
      const result = await paymentOperation({ action: 'status', order_nsu: ready.orderId });
      if (revision !== generation.current) return;
      const decision = checkoutPollDecision(result.status, attempts.current);
      if (decision === 'paid') {
        try { sessionStorage.removeItem(`9fit:checkout-request:${user.id}:${period}`); } catch { /* Optional. */ }
        window.dispatchEvent(new Event('9fit:access-updated'));
        navigate('/9fit/pagamento/retorno');
      } else if (decision === 'stop-review') setWait('review');
      else if (decision === 'stop-manual' && !manual) setWait('manual');
      else if (manual) setError('Ainda não recebemos a confirmação. Se você já pagou, aguarde alguns instantes e confira de novo — não pague outra vez.');
    } catch (e) {
      if (revision === generation.current) { if (checkoutPollDecision(undefined, attempts.current) === 'stop-manual' && !manual) setWait('manual'); if (manual) setError((e as Error)?.message || 'Não foi possível conferir agora. Não pague outra vez.'); }
    } finally { checkingRef.current = false; if (revision === generation.current) setChecking(false); }
  }, [ready, user, period, navigate]);
  useEffect(() => {
    if (!ready || wait !== 'waiting') return;
    const timer = setTimeout(() => void checkStatus(), CHECKOUT_POLL_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') void checkStatus(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [ready, wait, checking, checkStatus]);
  async function copyLink() {
    if (!ready) return;
    try { await navigator.clipboard.writeText(ready.url); setCopied(true); }
    catch { setError('Não foi possível copiar. Toque e segure no link abaixo para copiar.'); }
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
            <div><h2 className="font-display text-xl">Pague na página segura da InfinitePay</h2><p className="mt-1 text-sm text-muted-foreground">Por segurança, a InfinitePay não permite embutir o pagamento nesta tela. Ele abre em uma nova aba — <strong className="text-foreground">esta tela fica aberta</strong> e libera o acesso da conta <strong className="text-foreground">{user.email}</strong> assim que a confirmação chegar.</p></div>
            <a href={ready.url} target="_blank" rel="noopener noreferrer" className="block rounded-xl bg-primary p-4 text-center font-semibold text-primary-foreground transition hover:brightness-110">Abrir pagamento seguro <span aria-hidden>↗</span></a>
            <div className="grid gap-2 sm:grid-cols-2">
              <button onClick={() => void copyLink()} className="rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-foreground transition hover:bg-white/[0.04]">{copied ? 'Link copiado ✓' : 'Copiar link de pagamento'}</button>
              <button disabled={checking} onClick={() => { setError(''); void checkStatus(true); }} className="rounded-xl border border-primary/30 px-4 py-3 text-sm font-semibold text-primary transition hover:bg-primary/10 disabled:opacity-50">{checking ? 'Conferindo…' : 'Já paguei — conferir agora'}</button>
            </div>
            <p role="status" className="text-sm text-muted-foreground">{wait === 'review' ? 'Não encontramos a confirmação vinculada a esta conta. Fale com o suporte abaixo e não pague novamente.' : wait === 'manual' ? 'Ainda aguardamos a confirmação do provedor. Confira de novo em alguns instantes — não pague outra vez.' : 'Aguardando a confirmação do pagamento… você pode voltar para esta aba depois de pagar.'}</p>
            <p className="break-all text-[10px] font-data text-muted-foreground">{ready.url}</p>
            <a href={ready.url} className="block text-center text-xs text-muted-foreground underline">Se a nova aba não abrir, pagar nesta aba</a>
          </> : <>
            <div><h2 className="font-display text-xl">Tudo certo para continuar?</h2><p className="mt-1 text-sm text-muted-foreground">O acesso será vinculado à conta <strong className="text-foreground">{user.email}</strong>.</p></div>
            <button disabled={busy} onClick={() => void start()} className="w-full rounded-xl bg-primary p-4 font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50">{busy ? 'Preparando pagamento…' : 'Preparar pagamento seguro'} <span aria-hidden>→</span></button>
          </>}
          {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-red-200">{error}</p>}
        </>}
      </BillingCard>
      <p className="text-center text-xs text-muted-foreground">O pagamento é concluído na página segura da InfinitePay (Pix ou cartão). Esta tela aguarda a confirmação e libera seu acesso automaticamente.</p>
      <AppSupport />
    </div>
  </BillingShell>;
}
