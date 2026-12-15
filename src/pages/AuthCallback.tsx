import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { resolveLoginDestination } from '@/services/loginDestination.service';
import { postLoginDestination } from '@/lib/professionalReturn';
import { withTimeout } from '@/lib/withTimeout';
import { AUTH_BOOT_TIMEOUT_MS, clearLocalSupabaseSession, isInvalidSessionError } from '@/lib/authRecovery';
import {completeGoogleReferral} from '@/services/googleReferral';

function readOAuthCallbackError(): string | null {
  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return (
    search.get('error_description') ||
    search.get('error') ||
    hash.get('error_description') ||
    hash.get('error') ||
    null
  );
}

export default function AuthCallback() {
  const navigate = useNavigate();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setError(false);
    void (async () => {
      const oauthError = readOAuthCallbackError();
      if (oauthError) {
        await clearLocalSupabaseSession();
        if (active) navigate('/9fit/login?auth_error=oauth', { replace: true });
        return;
      }
      try {
        const fetchUser = async () => {
          const res = await withTimeout(supabase.auth.getUser(), AUTH_BOOT_TIMEOUT_MS);
          if (res.error) throw res.error;
          return res.data.user;
        };
        let user;
        try {
          user = await fetchUser();
        } catch (firstErr) {
          if (isInvalidSessionError(firstErr)) throw firstErr;
          user = await fetchUser();
        }
        if (!user) {
          if (active) navigate('/9fit/login?auth_error=oauth', { replace: true });
          return;
        }
        await withTimeout(completeGoogleReferral(user.id),AUTH_BOOT_TIMEOUT_MS).catch(()=>{});
        const destination = await withTimeout(resolveLoginDestination(user.id), AUTH_BOOT_TIMEOUT_MS);
        if (active) navigate(postLoginDestination(destination), { replace: true });
      } catch (err) {
        if (isInvalidSessionError(err)) {
          await clearLocalSupabaseSession();
          if (active) navigate('/9fit/login?auth_error=oauth', { replace: true });
          return;
        }
        if (active) setError(true);
      }
    })();
    return () => { active = false; };
  }, [navigate, retry]);
  return <main className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 p-6" role={error ? 'alert' : 'status'}>
    <p className="text-sm text-muted-foreground">{error ? 'Não foi possível carregar. Verifique sua conexão.' : 'Preparando seu início…'}</p>
    {error && (
      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => setRetry(value => value + 1)} className="rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold">
          Tentar de novo
        </button>
        <button
          type="button"
          onClick={async () => {
            await clearLocalSupabaseSession();
            navigate('/9fit/login', { replace: true });
          }}
          className="rounded-full border border-border px-5 py-2.5 text-sm text-foreground"
        >
          Sair e entrar de novo
        </button>
      </div>
    )}
  </main>;
}
