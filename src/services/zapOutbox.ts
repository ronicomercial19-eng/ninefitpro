export type QueuedZap = {
  id: string; userId: string; body: string; createdAt: number;
  attempts: number; nextAttempt: number; state: "queued" | "failed";
};
const database = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open("nine-zap-outbox", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("messages", { keyPath: "id" });
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
async function store<T>(mode: IDBTransactionMode, run: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("messages", mode);
    const request = run(tx.objectStore("messages"));
    tx.oncomplete = () => { db.close(); resolve(request.result); };
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error || request.error); };
  });
}
export const putZap = (message: QueuedZap) => store("readwrite", table => table.put(message));
export const deleteZap = (id: string) => store("readwrite", table => table.delete(id));
export async function listZap(userId: string) {
  const all = await store<QueuedZap[]>("readonly", table => table.getAll());
  return all.filter(m => m.userId === userId).sort((a, b) => a.createdAt - b.createdAt);
}
export function nextZapAttempt(message: QueuedZap, status?: number, now = Date.now(), code?: string): QueuedZap {
  const attempts = message.attempts + 1;
  const permanent = (status !== undefined && status >= 400 && status < 500 && status !== 429) ||
    !!code && /^(core_signature_|core_timestamp_|shared_secret_missing|core_origin_invalid|tenant_invalid|identity_conflict|thread_identity_conflict)/.test(code);
  return { ...message, attempts, state: permanent || attempts >= 5 ? "failed" : "queued",
    nextAttempt: now + Math.min(16, 2 ** (attempts - 1)) * 1000 };
}
