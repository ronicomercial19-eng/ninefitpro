// Correção do proprietário (23/dez): esquece embed e nova aba — o checkout
// abre ALI DENTRO do app. Nativo (Capacitor): browser interno em tela cheia
// (SFSafariViewController/Custom Tab) por cima do app. Web/PWA: mesma janela
// do app, e a redirect_url do provedor traz de volta para a confirmação.
// Sem iframe (a InfinitePay bloqueia) e sem liberar acesso por retorno de
// URL: só `paid` confirmado no servidor libera.
export const CHECKOUT_POLL_MS = 5000;
// 60 conferências × 5s ≈ 5 minutos de espera automática; depois disso a
// tela para de consultar sozinha e oferece "Já paguei — conferir agora".
export const CHECKOUT_POLL_MAX = 60;

export type CheckoutPollDecision = 'paid' | 'keep-waiting' | 'stop-manual' | 'stop-review';

export function checkoutPollDecision(
  status: 'ready' | 'paid' | 'pending' | 'manual_review' | undefined,
  attempt: number,
): CheckoutPollDecision {
  if (status === 'paid') return 'paid';
  if (status === 'manual_review') return 'stop-review';
  if (attempt >= CHECKOUT_POLL_MAX) return 'stop-manual';
  return 'keep-waiting';
}

export type CheckoutOpenMode = 'in-app-browser' | 'same-window';

// Nunca 'new-tab': dentro do app nativo é o browser interno; no web/PWA é a
// própria janela do app, que volta pela redirect_url para a confirmação.
export function checkoutOpenMode(isNativePlatform: boolean): CheckoutOpenMode {
  return isNativePlatform ? 'in-app-browser' : 'same-window';
}
