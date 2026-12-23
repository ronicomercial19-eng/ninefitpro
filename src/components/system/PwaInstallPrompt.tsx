import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const DISMISS_KEY = '9fit:pwa-install-dismissed-at';
const DISMISS_DAYS = 14;

// Manifest + service worker já existem (vite-plugin-pwa); faltava o convite.
// Android/Chrome: prompt nativo. iOS: instrução manual (Safari não dispara o evento).
export function PwaInstallPrompt() {
  const location = useLocation();
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosHint, setIosHint] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as { standalone?: boolean }).standalone === true;
    const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || 0);
    const recentlyDismissed = Date.now() - dismissedAt < DISMISS_DAYS * 24 * 60 * 60_000;
    if (standalone || recentlyDismissed) return;
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      setHidden(false);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIos) { setIosHint(true); setHidden(false); }
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  if (hidden || !location.pathname.startsWith('/9fit')) return null;
  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setHidden(true);
  };
  return (
    <div className="fixed bottom-36 left-3 right-3 z-[9999] mx-auto max-w-md rounded-2xl border border-border bg-background/95 p-3 text-sm shadow">
      <p className="font-semibold">Instalar o Nine Pro</p>
      <p className="mt-1 text-muted-foreground">
        {iosHint && !deferred
          ? 'No Safari: Compartilhar → Adicionar à Tela de Início. Abre como app e funciona sem sinal na academia.'
          : 'Abre como app, direto na tela inicial, e funciona sem sinal na academia.'}
      </p>
      <div className="mt-2 flex gap-2">
        {deferred && (
          <button
            className="rounded-full bg-primary px-4 py-2 font-semibold text-primary-foreground"
            onClick={() => {
              void deferred.prompt().then(() => deferred.userChoice).then(dismiss).catch(dismiss);
            }}
          >
            Instalar
          </button>
        )}
        <button className="rounded-full border border-border px-4 py-2" onClick={dismiss}>
          Agora não
        </button>
      </div>
    </div>
  );
}
