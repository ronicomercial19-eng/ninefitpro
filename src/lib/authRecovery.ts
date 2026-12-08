import { supabase } from '@/integrations/supabase/client';
import { withTimeout } from '@/lib/withTimeout';
import type {Session} from '@supabase/supabase-js';
import {resumableWorkout} from '@/lib/workoutOffline';

export const AUTH_BOOT_TIMEOUT_MS = 8000;

const INVALID_SESSION_PATTERNS = [
  'refresh_token_not_found',
  'invalid refresh token',
  'invalid_grant',
  'session_not_found',
  'session from session_id claim in jwt does not exist',
  'oauth state not found',
];

export function isInvalidSessionError(error: unknown): boolean {
  if (!error) return false;
  const msg = (
    typeof error === 'string'
      ? error
      : (error as { message?: string; code?: string; error_description?: string }).message ||
        (error as { code?: string }).code ||
        (error as { error_description?: string }).error_description ||
        ''
  ).toLowerCase();
  return INVALID_SESSION_PATTERNS.some((p) => msg.includes(p));
}

export async function clearLocalSupabaseSession(): Promise<void> {
  try {
    await withTimeout(supabase.auth.signOut({ scope: 'local' }), 3000);
  } catch {
    // Ignore signOut failures when clearing stale local tokens.
  }
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith('sb-')) keysToRemove.push(key);
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    localStorage.removeItem('ninefit_token');
    localStorage.removeItem('ninefit_user_id');
    sessionStorage.removeItem('ninefit_redirect_attempted');
  } catch {
    // Storage may be unavailable in restricted contexts.
  }
}

export async function getSessionWithBootRetry() {
  // Offline recovery only exposes the same account's locally saved workout.
  // Private routes still require live identity; sync always verifies getUser online.
  if(typeof navigator!=='undefined'&&!navigator.onLine){
    try{
      const cached=JSON.parse(localStorage.getItem('sb-mfrydtrzjxscbkaiwfnw-auth-token')||'null') as Session|null;
      if(cached?.user?.id&&cached.access_token&&resumableWorkout(cached.user.id))return cached;
    }catch{/* Fall back to the normal session flow. */}
  }
  const run = async () => {
    const res = await withTimeout(supabase.auth.getSession(), AUTH_BOOT_TIMEOUT_MS);
    if (res.error) throw res.error;
    return res.data.session;
  };
  try {
    return await run();
  } catch (firstError) {
    if (isInvalidSessionError(firstError)) throw firstError;
    return await run();
  }
}
