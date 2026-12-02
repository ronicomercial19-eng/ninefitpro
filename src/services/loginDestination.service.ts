import { supabase } from '@/integrations/supabase/client';
import { loginDestination, rolesFromIdentity } from '@/lib/loginDestination';
import { CUSTOMER_ENTRY, entryStorage, readEntry } from '@/lib/customerEntry';
import { withTimeout } from '@/lib/withTimeout';
export async function resolveLoginDestination(userId: string): Promise<string> {
  const identity = await withTimeout(supabase.from('vw_current_identity')
    .select('profile_role,roles,first_access_completed').eq('user_id', userId).maybeSingle());
  if (identity.error) throw new Error('Não foi possível carregar seu perfil. Tente novamente.');
  let roles = rolesFromIdentity(identity.data?.roles);
  if (!identity.data) {
    const legacy = await withTimeout(supabase.from('user_roles').select('role').eq('user_id', userId));
    if (legacy.error) throw new Error('Não foi possível carregar seu perfil. Tente novamente.');
    roles = legacy.data.map(row => row.role);
  }
  const destination = loginDestination(identity.data?.profile_role, roles);
  if (destination !== '/app' && (readEntry(entryStorage()) || identity.data?.first_access_completed !== true)) return CUSTOMER_ENTRY;
  return destination;
}
