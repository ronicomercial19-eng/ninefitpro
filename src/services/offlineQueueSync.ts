import { supabase } from '@/integrations/supabase/client';
import { acknowledgeOfflineOperation, readOfflineQueue } from '@/lib/offlineQueue';

const active = new Map<string, Promise<void>>();

export function syncOfflineQueue(userId: string): Promise<void> {
  const running = active.get(userId);
  if (running) return running;
  const run = async () => {
    if (!navigator.onLine) return;
    const verified = await supabase.auth.getUser();
    if (verified.error || verified.data.user?.id !== userId) return;
    for (let count = 0; count < 500 && navigator.onLine; count++) {
      const operation = readOfflineQueue(userId)[0];
      if (!operation) return;
      const { error } = await supabase
        .from('nutrition_logs')
        .insert({ ...operation.payload, id: operation.id });
      // 23505 = PK já existe: a gravação anterior chegou, só a resposta se perdeu.
      if (error && error.code !== '23505') throw error;
      acknowledgeOfflineOperation(userId, operation.id);
      window.dispatchEvent(new Event('9fit:nutrition-updated'));
      window.dispatchEvent(new Event('9fit:sync_updated'));
    }
  };
  const job = (async () => {
    if (navigator.locks) await navigator.locks.request('9fit-offline-queue:' + userId, run);
    else await run();
  })().finally(() => active.delete(userId));
  active.set(userId, job);
  return job;
}
