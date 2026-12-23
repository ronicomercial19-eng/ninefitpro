// A InfinitePay não permite embutir a página de pagamento em iframe/modal,
// nem devolve código Pix/QR Code por API (documentação oficial do Checkout
// Integrado, https://www.infinitepay.io/checkout-documentacao).
// Por isso a tela de confirmação fica aberta: o pagamento abre em nova aba
// na página segura do provedor e esta tela confere o pedido já vinculado à
// conta até o webhook/payment_check confirmar — sem novo pedido e sem
// liberar acesso por retorno de URL.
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
