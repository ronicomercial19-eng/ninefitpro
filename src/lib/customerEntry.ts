export const CUSTOMER_ENTRY = '/9fit/entrada';
export const PAYMENT_RETURN = '/9fit/pagamento/retorno';
const KEY = '9fit:entry-intent:v1';
export type EntryIntent = 'start' | 'payment_return' | 'purchase';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
// Intenção pré-login expira 24h após o PRIMEIRO registro: reler/revisitar a
// entrada não renova o prazo (sem expiração deslizante) e valor vencido ou
// inválido é apagado na leitura, não fica guardado para sempre no aparelho.
export const ENTRY_INTENT_TTL_MS = 24 * 60 * 60 * 1000;
function readTimed<T extends string>(store: Store | undefined, key: string, field: string, allowed: readonly T[], now: number): { value: T; at: number } | null {
  try {
    const raw = store?.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const value = parsed?.[field];
    const at = parsed?.at;
    if (!allowed.includes(value) || typeof at !== 'number' || !Number.isFinite(at) || at > now || now - at > ENTRY_INTENT_TTL_MS) {
      try { store?.removeItem(key); } catch { /* Optional. */ }
      return null;
    }
    return { value, at };
  } catch {
    try { store?.removeItem(key); } catch { /* Optional. */ }
    return null;
  }
}
function rememberTimed<T extends string>(store: Store | undefined, key: string, field: string, allowed: readonly T[], value: T, now: number) {
  // Mesma intenção já registrada e ainda válida: mantém o relógio original.
  const existing = readTimed(store, key, field, allowed, now);
  if (existing?.value === value) return;
  try { store?.setItem(key, JSON.stringify({ [field]: value, at: now })); } catch { /* Optional browser storage. */ }
}
export function rememberEntry(store: Store | undefined, intent: EntryIntent, now = Date.now()) {
  rememberTimed(store, KEY, 'intent', ['start','payment_return','purchase'] as const, intent, now);
}
export function readEntry(store: Store | undefined, now = Date.now()): EntryIntent | null {
  return readTimed(store, KEY, 'intent', ['start','payment_return','purchase'] as const, now)?.value ?? null;
}
export function clearEntry(store?: Store) { try { store?.removeItem(KEY); } catch { /* Optional. */ } }
export function entryStorage(): Store | undefined { try { return localStorage; } catch { return undefined; } }

// Plano escolhido antes do login: só orienta a navegação (qual card vem selecionado).
// Nunca confere acesso nem pagamento.
const PLAN_KEY = '9fit:purchase-plan:v1';
export type PurchasePlan = 'basic' | 'annual';
export function rememberPlan(store: Store | undefined, plan: PurchasePlan, now = Date.now()) {
  rememberTimed(store, PLAN_KEY, 'plan', ['basic','annual'] as const, plan, now);
}
export function readPlan(store: Store | undefined, now = Date.now()): PurchasePlan | null {
  return readTimed(store, PLAN_KEY, 'plan', ['basic','annual'] as const, now)?.value ?? null;
}
export function clearPlan(store?: Store) { try { store?.removeItem(PLAN_KEY); } catch { /* Optional. */ } }
export function planDestination(destination: string, plan: PurchasePlan | null) {
  return destination === '/9fit/planos' && plan ? `/9fit/checkout/${plan}` : destination;
}

export interface EntryState { roleHome: string; firstAccessDone: boolean; googleIdentity: boolean; athleteId: string | null; intent: EntryIntent; access?: boolean; }
// Routing only: payment status/query params never confer entitlement.
export function setupDestination(state: EntryState) {
  if (state.roleHome === '/app') return '/app';
  if (state.intent === 'purchase' && !state.access) return '/9fit/planos';
  if (!state.athleteId) return '/9fit/os';
  if (!state.firstAccessDone && !state.googleIdentity) return '/9fit/first-access';
  return '/9fit/os';
}
export function confirmedAccess(subscription: { status?: string; expires_at?: string | null } | null, now = Date.now()) {
  if (!subscription || !['active','trialing'].includes(subscription.status || '')) return false;
  if (subscription.expires_at == null) return true;
  const expires = Date.parse(subscription.expires_at);
  return Number.isFinite(expires) && expires > now;
}
