import { mirrorEvent } from '@/services/intelligenceHub.service';
import { friendlyErrorCode } from '@/lib/renderRecovery';

const lastSent = new Map<string, number>();

export function clientErrorContext(kind: string, errorId: string) {
  return {
    kind,
    error_id: errorId,
    // Código curto exibido na tela; cruza relato do usuário com o UUID acima.
    friendly_code: friendlyErrorCode(errorId),
    release: __APP_RELEASE__,
    route: window.location.pathname,
  };
}

export function reportClientError(kind: string, errorId: string) {
  const context = clientErrorContext(kind, errorId);
  console.error('[FitPro] client error', context);
  const key = `${kind}:${context.route}`;
  const now = Date.now();
  if (now - (lastSent.get(key) || 0) < 60_000) return;
  lastSent.set(key, now);
  void mirrorEvent('client_error', context).then(sent => {
    if (!sent) console.warn('[FitPro] erro sem confirmação de telemetria', context);
  });
}
