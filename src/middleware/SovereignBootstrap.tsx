import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { resolveLoginDestination } from '@/services/loginDestination.service';
import { cleanAuthUrl, readIncomingAuth, tokenMatchesProject } from '@/lib/authTokens';
import { CUSTOMER_ENTRY, PAYMENT_RETURN, entryStorage, readEntry, rememberEntry } from '@/lib/customerEntry';
import { isPublicEntryRoute } from '@/lib/publicEntryRoutes';
import { withTimeout } from '@/lib/withTimeout';
import { AUTH_BOOT_TIMEOUT_MS, clearLocalSupabaseSession, getSessionWithBootRetry, isInvalidSessionError } from '@/lib/authRecovery';
import {completeGoogleReferral} from '@/services/googleReferral';

type Outcome = 'ready' | 'error';
// StrictMode/remounts must not consume the same refresh token twice.
let bootstrap: Promise<Outcome> | undefined;
async function establishSession(): Promise<Outcome> {
  if (window.location.pathname === PAYMENT_RETURN) rememberEntry(entryStorage(), 'payment_return');
  if (window.location.pathname === CUSTOMER_ENTRY) rememberEntry(entryStorage(), new URLSearchParams(window.location.search).get('intent') === 'purchase' ? 'purchase' : readEntry(entryStorage()) || 'start');
  const url = window.location.href;
  const incoming = readIncomingAuth(url);
  const recovering = window.location.pathname === '/reset-password';
  const incomingFailure = ():Outcome => {
    if(!recovering)return 'error';
    window.history.replaceState({},'','/reset-password?recovery_error=1');return 'ready';
  };
  if (incoming.kind !== 'none') {
    window.history.replaceState({}, '', cleanAuthUrl(url));
    if (incoming.kind !== 'session' || !tokenMatchesProject(incoming.accessToken, 'https://mfrydtrzjxscbkaiwfnw.supabase.co')) return incomingFailure();
    try {
      const { data, error } = await withTimeout(
        supabase.auth.setSession({ access_token: incoming.accessToken, refresh_token: incoming.refreshToken }),
        AUTH_BOOT_TIMEOUT_MS,
      );
      if (error || !data.session) return incomingFailure();
      const verified = await withTimeout(supabase.auth.getUser(), AUTH_BOOT_TIMEOUT_MS);
      if (verified.error || !verified.data.user) return incomingFailure();
      if (recovering) return 'ready';
      await withTimeout(completeGoogleReferral(verified.data.user.id),AUTH_BOOT_TIMEOUT_MS).catch(()=>{});
      window.history.replaceState({}, '', await withTimeout(resolveLoginDestination(verified.data.user.id), AUTH_BOOT_TIMEOUT_MS));
      return 'ready';
    } catch { return incomingFailure(); }
  }
  try {
    const session = await getSessionWithBootRetry();
    if (session || isPublicEntryRoute(window.location.pathname)) return 'ready';
    // The direct login remains available if the central portal is unavailable.
    window.location.replace('/9fit/login');
    return 'ready';
  } catch (err) {
    if (isInvalidSessionError(err)) {
      await clearLocalSupabaseSession();
      if (!isPublicEntryRoute(window.location.pathname)) window.location.replace('/9fit/login');
      return 'ready';
    }
    return 'error';
  }
}
export function SovereignBootstrap({ children }: { children: React.ReactNode }) {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    let active = true;
    bootstrap ??= establishSession();
    void bootstrap.then(result => { if (active) setOutcome(result); });
    return () => { active = false; };
  }, [retryKey]);
  const handleRetry = () => {
    bootstrap = undefined;
    setOutcome(null);
    setRetryKey(v => v + 1);
  };
  const handleSignOutAndRelogin = async () => {
    bootstrap = undefined;
    await clearLocalSupabaseSession();
    window.location.replace('/9fit/login');
  };
  if (outcome === 'error') return (
    <main className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
      <section className="max-w-sm text-center space-y-4" role="alert">
        <p className="text-muted-foreground text-sm">Não foi possível carregar. Verifique sua conexão.</p>
        <div className="flex flex-col gap-2">
          <button type="button" onClick={handleRetry} className="rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold">
            Tentar de novo
          </button>
          <button type="button" onClick={() => void handleSignOutAndRelogin()} className="rounded-full border border-border px-5 py-2.5 text-sm text-foreground">
            Sair e entrar de novo
          </button>
        </div>
      </section>
    </main>
  );
  if (!outcome) return <div className="min-h-screen bg-background text-foreground flex items-center justify-center" role="status">Validando seu acesso…</div>;
  return <>{children}</>;
}
