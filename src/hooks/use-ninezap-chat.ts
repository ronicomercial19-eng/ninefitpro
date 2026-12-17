import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { withTimeout } from "@/lib/withTimeout";
import { useEffect, useState } from "react";
import { deleteZap, listZap, nextZapAttempt, putZap, type QueuedZap } from "@/services/zapOutbox";

export type ZapMessage = {
  id: string; thread_id: string; sender_type: "user" | "agent" | "operator" | string;
  body: string; created_at: string; external_id?: string | null;
};
export const zapMessagesKey = (userId?: string, threadId?: string) => ["zap", "messages", userId, threadId] as const;
const queueKey = (userId?: string) => ["zap", "outbox", userId] as const;
class ZapRequestError extends Error {
  constructor(public status?: number, public code?: string) { super(code || "chat_unavailable"); }
}
async function invokeZap(action: string, options?: Parameters<typeof supabase.functions.invoke>[1]) {
  const { data, error } = await supabase.functions.invoke("zap-proxy?action=" + action, { method: "GET", ...options });
  if (error) {
    const response = (error as { context?: Response }).context;
    const payload = response instanceof Response ? await response.clone().json().catch(() => null) : null;
    throw new ZapRequestError(response instanceof Response ? response.status : undefined, payload?.error);
  }
  return data;
}
const flushing = new Map<string, Promise<void>>();
async function flushZap(userId: string, onChange: () => void) {
  const current = flushing.get(userId);
  if (current) return current;
  const task = (async () => {
    if (!navigator.onLine) return;
    for (const message of await listZap(userId)) {
      if (message.state !== "queued" || message.nextAttempt > Date.now()) continue;
      try {
        // Never send a persisted message under a different active session.
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user.id !== userId) return;
        await withTimeout(invokeZap("messages.send", { method: "POST", body: { body: message.body, external_id: message.id, expected_user_id: userId } }));
        await deleteZap(message.id);
      } catch (error) {
        const failure = error instanceof ZapRequestError ? error : undefined;
        await putZap(nextZapAttempt(message, failure?.status, Date.now(), failure?.code));
      }
      onChange();
    }
  })();
  flushing.set(userId, task);
  try { await task; } finally { flushing.delete(userId); }
}
export function useZapThread(userId?: string, _subject = "Atendimento FitPro", active = true) {
  return useQuery({
    queryKey: ["zap", "thread", userId], enabled: Boolean(userId) && active,
    staleTime: Infinity, retry: false,
    queryFn: async () => {
      const data = await withTimeout(invokeZap("thread.ensure", { method: "POST" }));
      if (!data?.thread_id) throw new Error("9ZAP não retornou a conversa");
      return data.thread_id as string;
    },
  });
}
export function useZapMessages(threadId?: string, active = true, userId?: string) {
  const [visible, setVisible] = useState(() => document.visibilityState === "visible");
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return useQuery({
    queryKey: zapMessagesKey(userId, threadId), enabled: Boolean(userId && threadId && active),
    retry: 2, refetchInterval: active && visible ? 7_000 : false,
    refetchIntervalInBackground: false, refetchOnWindowFocus: true,
    queryFn: async () => {
      const data = await withTimeout(invokeZap("messages.list"));
      const messages: ZapMessage[] = data?.messages ?? [];
      return Array.from(new Map(messages.map(message => [message.id, message])).values());
    },
  });
}
export function useZapOutbox(userId?: string, active = true) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: queueKey(userId), enabled: !!userId && active,
    queryFn: () => listZap(userId!), refetchInterval: active ? 15000 : false });
  useEffect(() => {
    if (!userId || !active || !query.data?.some(m => m.state === "queued")) return;
    const change = () => {
      void client.invalidateQueries({ queryKey: queueKey(userId) });
      void client.invalidateQueries({ queryKey: ["zap", "messages", userId] });
    };
    const run = () => { if (document.visibilityState === "visible") void flushZap(userId, change).catch(() => {}); };
    run();
    const timer = window.setInterval(run, 2000);
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", run);
    return () => { clearInterval(timer); window.removeEventListener("online", run); document.removeEventListener("visibilitychange", run); };
  }, [userId, active, client, query.data]);
  const retry = async (message: QueuedZap) => {
    if (!userId || message.userId !== userId) return;
    await putZap({ ...message, attempts: 0, nextAttempt: 0, state: "queued" });
    await client.invalidateQueries({ queryKey: queueKey(userId) });
    await flushZap(userId, () => { void client.invalidateQueries({ queryKey: ["zap"] }); });
  };
  return { ...query, retry };
}
export function useSendZap(threadId?: string, userId?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: string) => {
      if (!userId || !body.trim() || body.length > 4000) throw new Error("Mensagem inválida");
      const message: QueuedZap = { id: "fitpro:msg:" + crypto.randomUUID(), userId, body,
        createdAt: Date.now(), attempts: 0, nextAttempt: 0, state: "queued" };
      await putZap(message);
      return message;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: queueKey(userId) }),
  });
}
