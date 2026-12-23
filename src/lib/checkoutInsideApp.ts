import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { checkoutOpenMode, type CheckoutOpenMode } from '@/lib/checkoutHandoff';

// Abre o checkout InfinitePay DENTRO do app, sem nova aba e sem iframe:
// - App nativo: browser interno do Capacitor em tela cheia, por cima do app;
//   fechar/concluir dispara onFinished e a confirmação confere o pedido.
// - Web/PWA: navega na mesma janela do app; a redirect_url do provedor
//   retorna para /9fit/pagamento/retorno, que só libera com `paid`.
export async function openCheckoutInsideApp(
  url: string,
  onFinished?: () => void,
): Promise<CheckoutOpenMode> {
  const mode = checkoutOpenMode(Capacitor.isNativePlatform());
  if (mode === 'in-app-browser') {
    if (onFinished) {
      const handle = await Browser.addListener('browserFinished', () => {
        void handle.remove();
        onFinished();
      });
    }
    await Browser.open({ url, presentationStyle: 'fullscreen' });
    return mode;
  }
  window.location.assign(url);
  return mode;
}

// Fecha o browser interno quando o servidor confirma `paid` com ele aberto.
// No Android o close é no-op do plugin: o usuário fecha e a confirmação,
// que já conferiu o pedido, está esperando atrás.
export async function closeCheckoutInsideApp(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try { await Browser.close(); } catch { /* Já fechado pelo usuário. */ }
}
