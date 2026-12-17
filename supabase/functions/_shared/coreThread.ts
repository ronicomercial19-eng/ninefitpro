import { CoreError, uuid } from "./coreClient.ts";

type Core = (fn: "zap-api" | "core-events", path: string, method?: "GET" | "POST", body?: unknown, idempotencyKey?: string) => Promise<any>;
export async function ensureCoreThread(db: any, core: Core, a: { id: string; user_id: string; name?: string; phone: string }, forceRefresh = false) {
  const saved = await db.from("core_chat_threads").select("thread_id,athlete_id,phone").eq("user_id", a.user_id).maybeSingle();
  if (saved.error) throw new CoreError(503, "storage_unavailable");
  if (saved.data && saved.data.athlete_id !== a.id) throw new CoreError(409, "identity_conflict");
  if (!forceRefresh && uuid(saved.data?.thread_id) && saved.data.phone === a.phone) return { id: saved.data.thread_id, reused: true };
  // Discover legacy conversations only when no trustworthy local mapping exists.
  const legacyKey = "fitpro:" + a.user_id;
  const canonicalKey = "fitpro:user:" + a.user_id;
  let externalKey = canonicalKey;
  if (!saved.data) {
    const legacy = await core("zap-api", "/api/public/zap/threads?external_key=" + encodeURIComponent(legacyKey));
    if (Array.isArray(legacy.threads) && legacy.threads.length) externalKey = legacyKey;
  } else {
    const legacy = await core("zap-api", "/api/public/zap/threads?external_key=" + encodeURIComponent(legacyKey));
    if (Array.isArray(legacy.threads) && legacy.threads.some((t: any) => t.id === saved.data.thread_id)) externalKey = legacyKey;
  }
  const result = await core("zap-api", "/api/public/zap/threads", "POST", {
    external_key: externalKey, subject: a.name || "Atendimento FitPro",
    context: { user_id: a.user_id, athlete_id: a.id, name: a.name || "Aluno", phone: a.phone },
  });
  if (!uuid(result.thread?.id)) throw new CoreError(502, "invalid_core_thread");
  if (!forceRefresh && saved.data && result.thread.id !== saved.data.thread_id) throw new CoreError(409, "thread_identity_conflict");
  const write = await db.from("core_chat_threads").upsert({ user_id: a.user_id, athlete_id: a.id,
    thread_id: result.thread.id, phone: a.phone, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (write.error) throw new CoreError(503, "storage_unavailable");
  return { id: result.thread.id, reused: result.reused === true };
}
