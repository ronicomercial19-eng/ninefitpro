import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { loginDestination, rolesFromIdentity } from '@/lib/loginDestination';
import { clearEntry, clearPlan, CUSTOMER_ENTRY, entryStorage, PAYMENT_RETURN, planDestination, readEntry, readPlan, rememberEntry, setupDestination } from '@/lib/customerEntry';
import { paidAccessAvailable, parsePaidAccess } from '@/lib/paidAccess';
import { AppSupport } from '@/components/9fit/AppSupport';
import { pendingPayment } from '@/lib/paymentReturn';
import { withTimeout } from '@/lib/withTimeout';
import { JourneyCard, JourneyShell } from '@/components/9fit/JourneyShell';
import { normalizeBrazilianPhone } from '@/lib/phone';

export default function CustomerEntry() {
  const { user, userRole, loading: authLoading } = useAuth();
  const userId = user?.id;
  const googleIdentity = !!user?.identities?.some(i => i.provider === 'google');
  const location = useLocation();
  const navigate = useNavigate();
  const paymentReturn = location.pathname === PAYMENT_RETURN;
  const purchase = new URLSearchParams(location.search).get('intent') === 'purchase';
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{ destination: string; access: boolean; missingProfile: boolean; phoneMissing: boolean } | null>(null);
  const [contactPhone, setContactPhone] = useState('');
  const [error, setError] = useState(false);
  const [provisioning, setProvisioning] = useState(false);
  const [provisionError, setProvisionError] = useState('');
  useEffect(() => {
    rememberEntry(entryStorage(), paymentReturn ? 'payment_return' : purchase ? 'purchase' : readEntry(entryStorage()) || 'start');
  }, [paymentReturn, purchase]);
  useEffect(() => {
    if (!userId || authLoading) return;
    if (pendingPayment() && readEntry(entryStorage()) === 'payment_return') { navigate(PAYMENT_RETURN, { replace: true }); return; }
    let active = true; setError(false); setState(null);
    void (async () => {
      try {
        const intent = purchase ? 'purchase' : paymentReturn ? 'payment_return' : readEntry(entryStorage()) || 'start';
        const [identity, accessStatus] = await withTimeout(Promise.all([
          supabase.from('vw_current_identity').select('profile_role,roles,first_access_completed,athlete_id').eq('user_id', userId).maybeSingle(),
          supabase.rpc('fn_fitpro_access_status' as never),
        ]));
        if (identity.error || accessStatus.error) throw identity.error || accessStatus.error;
        const roles = rolesFromIdentity(identity.data?.roles);
        const roleHome = loginDestination(identity.data?.profile_role ?? userRole, roles);
        const athleteId = identity.data?.athlete_id ?? null;
        let firstAccessDone = identity.data?.first_access_completed === true;
        if (athleteId && !firstAccessDone && !googleIdentity) {
          const athlete = await withTimeout(supabase.from('athletes').select('password_changed').eq('id', athleteId).single());
          if (athlete.error) throw athlete.error;
          firstAccessDone = athlete.data.password_changed === true;
        }
        const access = parsePaidAccess(accessStatus.data);
        const registeredAccess = paidAccessAvailable(access, Date.parse(access.server_now));
        const destination = setupDestination({ roleHome, athleteId, firstAccessDone, googleIdentity, intent, access: registeredAccess });
        const [profile, athlete] = await withTimeout(Promise.all([
          supabase.from('profiles').select('phone').eq('user_id', userId).maybeSingle(),
          athleteId ? supabase.from('athletes').select('phone').eq('id', athleteId).maybeSingle() : Promise.resolve({ data: null, error: null }),
        ]));
        if (profile.error || athlete.error) throw profile.error || athlete.error;
        const savedPhone = normalizeBrazilianPhone(profile.data?.phone) || normalizeBrazilianPhone(athlete.data?.phone);
        if (active) {
          setContactPhone(savedPhone || '');
          setState({ destination, access: registeredAccess, missingProfile: !athleteId && roleHome !== '/app', phoneMissing: !savedPhone });
        }
      } catch { if (active) setError(true); }
    })();
    return () => { active = false; };
  }, [userId, googleIdentity, userRole, authLoading, revision, paymentReturn, purchase, navigate]);
  // Retoma o checkout escolhido antes do login; não confirma acesso nem pagamento.
  const proceed = () => { if (!state || state.phoneMissing) return; const target = planDestination(state.destination, readPlan(entryStorage())); clearEntry(entryStorage()); clearPlan(entryStorage()); navigate(target, { replace: true }); };
  async function saveContactPhone() {
    if (!userId || !state) return;
    const normalized = normalizeBrazilianPhone(contactPhone);
    if (!normalized) { setProvisionError('Informe um WhatsApp brasileiro válido com DDD.'); return; }
    setProvisioning(true); setProvisionError('');
    try {
      const result = await withTimeout(supabase.from('profiles').update({ phone: normalized }).eq('user_id', userId).select('user_id').maybeSingle());
      if (result.error || !result.data) throw new Error('profile_phone');
      setContactPhone(normalized);
      setState(previous => previous ? { ...previous, phoneMissing: false } : previous);
      window.dispatchEvent(new Event('9fit:profile-updated'));
    } catch { setProvisionError('Não foi possível salvar o WhatsApp. Confira o número e tente novamente.'); }
    finally { setProvisioning(false); }
  }
  async function createTeamProfile() {
    if (provisioning) return;
    setProvisioning(true); setProvisionError('');
    try {
      const result = await withTimeout(supabase.rpc('fn_ensure_ninefit_customer' as any));
      if (result.error || !result.data) throw new Error('profile');
      window.dispatchEvent(new Event('9fit:profile-updated'));
      setRevision(n => n + 1);
    } catch { setProvisionError('Não foi possível criar ou vincular sua ficha. Confirme seu e-mail e solicite revisão ao suporte; não crie outra conta.'); }
    finally { setProvisioning(false); }
  }
  useEffect(() => {
    if (!paymentReturn || !state?.access || state.missingProfile || state.phoneMissing) return;
    clearEntry(entryStorage());
    navigate(state.destination, { replace: true });
  }, [paymentReturn, state, navigate]);
  return <JourneyShell title={paymentReturn ? 'Vamos continuar no app' : 'Continue de onde parou'} eyebrow="9FIT · ENTRADA" backTo="/9fit/login" backLabel="Voltar ao login" steps={['Entrada', 'Acesso', 'Configuração']} activeStep={user ? state ? 2 : 1 : 0}>
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-muted-foreground">Cadastro, configuração inicial e assinatura são etapas diferentes. Entrar ou voltar do checkout não confirma pagamento.</p>
      <JourneyCard className="space-y-4">
      {authLoading ? <p role="status" className="text-sm text-muted-foreground">Carregando sua conta…</p> : !user ? <>
        <div><h2 className="font-display text-xl">Entre para continuar</h2><p className="mt-1 text-sm text-muted-foreground">Já tem conta? Entre nela. Se pagou com outro e-mail, não crie uma segunda conta para tentar liberar o plano.</p></div>
        <Link className="block rounded-xl bg-primary p-4 text-center font-semibold text-primary-foreground" to={`/auth?entry=${paymentReturn ? 'payment_return' : purchase ? 'purchase' : 'start'}`}>Entrar ou criar conta <span aria-hidden>→</span></Link>
        <p className="text-xs leading-relaxed text-muted-foreground">Após confirmar seu e-mail ou entrar com Google, retomaremos esta etapa. Acesso concedido pela equipe não exige uma nova compra.</p>
      </> : error ? <div role="alert" className="space-y-3"><p className="text-sm">Não foi possível conferir sua conta. Nenhuma cobrança ou alteração de acesso foi feita.</p><button className="text-sm text-primary underline" onClick={() => setRevision(n => n + 1)}>Tentar novamente</button></div> : !state ? <p role="status" className="text-sm text-muted-foreground">Conferindo seu acesso e sua configuração…</p> : <>
        <p role="status" className="rounded-xl border border-primary/20 bg-primary/[0.06] p-4 text-sm leading-relaxed">{state.access ? 'Seu acesso está confirmado no app. Não é necessário pagar novamente.' : paymentReturn ? 'Retorno recebido. Ainda não há acesso ativo confirmado nesta conta. Não pague novamente enquanto conferimos.' : 'Você pode começar a configuração sem confirmar uma nova compra. Recursos pagos dependem do acesso registrado.'}</p>
        {state.missingProfile && <div className="space-y-3"><p className="text-sm leading-relaxed text-muted-foreground">Sua conta existe, mas ainda não há ficha de atleta vinculada. Ao criar sua ficha, ela ficará sob responsabilidade da equipe NINE FIT (Rony).</p><button disabled={provisioning} onClick={() => void createTeamProfile()} className="w-full rounded-xl border border-primary/40 p-4 text-sm font-semibold text-primary disabled:opacity-50">{provisioning ? 'Preparando sua ficha…' : 'Criar minha ficha com a equipe NINE FIT'}</button><p role="alert" className="text-sm text-destructive">{provisionError}</p></div>}
        {state.phoneMissing && <div className="space-y-3"><label htmlFor="entry-whatsapp" className="block text-sm font-medium">WhatsApp para atendimento</label><input id="entry-whatsapp" type="tel" autoComplete="tel" required value={contactPhone} onChange={event => setContactPhone(event.target.value)} placeholder="(11) 99999-9999" className="w-full rounded-xl border border-border bg-background p-3"/><p className="text-xs leading-relaxed text-muted-foreground">Vincula sua conta ao atendimento do 9FIT. Isso não ativa mensagens promocionais.</p><button disabled={provisioning} onClick={() => void saveContactPhone()} className="w-full rounded-xl border border-primary/40 p-4 text-sm font-semibold text-primary disabled:opacity-50">{provisioning ? 'Salvando…' : 'Salvar WhatsApp'}</button><p role="alert" className="text-sm text-destructive">{provisionError}</p></div>}
        {!state.phoneMissing && <button onClick={proceed} className="w-full rounded-xl bg-primary p-4 font-semibold text-primary-foreground">{state.destination === '/9fit/planos' ? (readPlan(entryStorage()) ? 'Continuar para o pagamento' : 'Ver planos e condições') : state.missingProfile ? 'Abrir início' : state.access ? 'Continuar para o app' : 'Continuar minha configuração'} <span aria-hidden>→</span></button>}
        <button className="text-sm text-muted-foreground underline" onClick={() => setRevision(n => n + 1)}>Conferir confirmação novamente</button>
      </>}
      </JourneyCard>
      <AppSupport />
      <Link to={CUSTOMER_ENTRY} className="block text-center text-sm text-muted-foreground">Entrada do 9FIT PRO</Link>
    </div>
  </JourneyShell>;
}
