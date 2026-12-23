import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { readOfflineQueue, OFFLINE_QUEUE_EVENT } from '@/lib/offlineQueue';
import { readWorkoutOffline } from '@/lib/workoutOffline';
import { syncOfflineQueue } from '@/services/offlineQueueSync';
import { syncWorkoutOffline } from '@/services/workoutOfflineSync';

// Indicador de conexão + pendências offline. Sem rede ou com fila, a aluna
// vê o estado real; online e sincronizado, some da tela.
export function ConnectionStatus() {
  const { user } = useAuth();
  const [online, setOnline] = useState(() => navigator.onLine);
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (!user) return;
    const refresh = () =>
      setPending(readOfflineQueue(user.id).length + readWorkoutOffline(user.id).operations.length);
    const flush = () => {
      refresh();
      if (!navigator.onLine) return;
      setSyncing(true);
      void Promise.allSettled([syncOfflineQueue(user.id), syncWorkoutOffline(user.id)])
        .finally(() => { setSyncing(false); refresh(); });
    };
    const onOnline = () => { setOnline(true); flush(); };
    const onOffline = () => setOnline(false);
    refresh();
    flush();
    const timer = setInterval(flush, 30_000);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener(OFFLINE_QUEUE_EVENT, refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener(OFFLINE_QUEUE_EVENT, refresh);
    };
  }, [user?.id]);

  if (!user || (online && pending === 0)) return null;
  return (
    <div
      role="status"
      className="fixed bottom-24 left-1/2 z-[10000] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-border bg-background/95 px-3 py-1.5 text-xs shadow"
    >
      <span className={online ? 'h-2 w-2 rounded-full bg-emerald-500' : 'h-2 w-2 rounded-full bg-amber-500'} />
      {!online
        ? 'Sem conexão — registrando neste aparelho'
        : `${pending} registro(s) aguardando sincronização`}
      {online && pending > 0 && (
        <button
          className="underline"
          disabled={syncing}
          onClick={() => {
            setSyncing(true);
            void Promise.allSettled([syncOfflineQueue(user.id), syncWorkoutOffline(user.id)])
              .finally(() => setSyncing(false));
          }}
        >
          {syncing ? 'Sincronizando…' : 'Sincronizar'}
        </button>
      )}
    </div>
  );
}
