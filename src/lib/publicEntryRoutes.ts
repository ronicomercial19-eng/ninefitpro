const exact = new Set(['/', '/treinar', '/auth', '/auth/callback', '/login', '/register', '/forgot-password', '/9fit/login', '/9fit', '/9fit/onboarding', '/9fit/first-access', '/sales', '/suporte', '/whatsapp-redirect', '/assessment', '/app/pagamento/retorno', '/9fit/entrada', '/9fit/pagamento/retorno']);

/**
 * Commercial offer pages a guest must be able to see before logging in.
 * Viewing the offer never grants access: checkout/payment confirmation and
 * the paid-access gate remain authoritative for the student area.
 */
const offer = new Set(['/9fit/planos', '/9fit/primepass', '/9fit/prime', '/9fit/premium', '/9fit/billing']);
export function isPublicOfferRoute(path: string) {
  return offer.has(path) || path.startsWith('/9fit/oferta/');
}

/** A guest can view these pages; individual actions still check the account. */
export function isPublicEntryRoute(path: string) {
  return path === '/reset-password' || exact.has(path) || isPublicOfferRoute(path) || path.startsWith('/9fit/checkout/');
}
