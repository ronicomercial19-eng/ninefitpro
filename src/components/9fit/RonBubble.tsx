import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { RonOpenRequest } from './RonConciergeSheet';
import { RonErrorBoundary } from './RonErrorBoundary';
import { goBackOrHome } from '@/lib/ninefitNavigation';

// Keep chat queries, calendar and voice initialization out of ordinary navigation.
export function RonBubble() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [request, setRequest] = useState<RonOpenRequest | null>(null);
  // Cada tentativa cria um lazy novo: um chunk que falhou fica rejeitado no
  // lazy antigo, e remontar o mesmo componente nunca reimporta.
  const [attempt, setAttempt] = useState(0);
  const RonConciergeSheet = useMemo(
    () => lazy(() => import('./RonConciergeSheet').then(module => ({ default: module.RonConciergeSheet }))),
    [attempt],
  );
  const onRonRoute = pathname === '/9fit/ron';
  const active = onRonRoute || request !== null;
  useEffect(() => {
    const open = (event: Event) => { if (!active) setRequest((event as CustomEvent<RonOpenRequest>).detail || {}); };
    const shortcut = (event: KeyboardEvent) => {
      if (!active && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setRequest({}); }
    };
    window.addEventListener('9fit:open-ron-concierge', open);
    window.addEventListener('keydown', shortcut);
    return () => { window.removeEventListener('9fit:open-ron-concierge', open); window.removeEventListener('keydown', shortcut); };
  }, [active]);
  if (!active) return null;
  return (
    <RonErrorBoundary
      key={attempt}
      onRetry={() => setAttempt(a => a + 1)}
      onClose={() => { setRequest(null); if (onRonRoute) goBackOrHome(navigate); }}
    >
      <Suspense fallback={
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4">
          <p role="status" className="w-full max-w-md rounded-t-2xl border border-white/10 bg-dark-900 p-6 text-center text-sm text-muted-foreground sm:rounded-2xl">
            Abrindo RON…
          </p>
        </div>
      }>
        <RonConciergeSheet initialRequest={request} />
      </Suspense>
    </RonErrorBoundary>
  );
}
