import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { withTimeout } from '@/lib/withTimeout';

// Chave pública VAPID do 9FIT (a privada fica só no edge function send-push)
const VAPID_PUBLIC_KEY = "BOdSB4k3SK8y9ihm24cFJ5CLk0dwHay-C02DbjvSLh875bNezXi1N13mT_R8a_SOW_ezD1QS6aIKIDGoddkk5Cc";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

export type PushPermission = NotificationPermission | "unsupported";

function unsupportedReason(): string | null {
  if (typeof window === "undefined") return "unsupported";
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return null;
  // iOS Safari only exposes Web Push to an installed (standalone) PWA.
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches
    || (navigator as any).standalone === true;
  return ios && !standalone ? "ios_install_required" : "unsupported";
}

export function usePushNotifications() {
  const { user } = useAuth();
  const [reason] = useState(unsupportedReason);
  const supported = reason === null;
  const [permission, setPermission] = useState<PushPermission>(() =>
    reason === null ? Notification.permission : "unsupported");
  const [subscribed, setSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);
  const owner = useRef(user?.id);
  owner.current = user?.id;

  const checkSubscription = useCallback(async () => {
    const expected = user?.id;
    setSubscribed(false);
    if (!supported || !expected) return;
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (!sub) return;
      const { data, error } = await withTimeout(supabase.from('push_subscriptions').select('endpoint').eq('user_id',expected).eq('endpoint',sub.endpoint).maybeSingle());
      if (error) throw error;
      if (!data && Notification.permission === "granted") {
        // Endpoint rotated (pushsubscriptionchange) or row was pruned:
        // re-link this device to the signed-in account, no prompt needed.
        const json = sub.toJSON() as any;
        const { error: upsertError } = await withTimeout(supabase.from("push_subscriptions" as any).upsert({
          user_id: expected, endpoint: json.endpoint,
          p256dh: json.keys.p256dh, auth: json.keys.auth,
          user_agent: navigator.userAgent.slice(0, 300),
        }, { onConflict: "endpoint" }));
        if (upsertError) throw upsertError;
        if (owner.current === expected) setSubscribed(true);
        return;
      }
      if (owner.current === expected) setSubscribed(!!data);
    } catch { if(owner.current === expected) setSubscribed(false); }
  }, [supported, user?.id]);

  useEffect(() => { checkSubscription(); }, [checkSubscription]);

  const subscribe = async () => {
    if (!supported) {
      toast.error("Seu navegador não suporta notificações push");
      return;
    }
    if (!user) {
      toast.error("Faça login para ativar notificações");
      return;
    }

    setLoading(true);
    const expected = user.id;
    try {
      const permission = await Notification.requestPermission();
      setPermission(permission);
      if(owner.current !== expected) return;
      if (permission !== "granted") {
        toast.error("Permissão de notificação negada");
        setLoading(false);
        return;
      }

      const reg = await navigator.serviceWorker.register("/sw.js");
      await withTimeout(navigator.serviceWorker.ready, 8000);

      let sub = await reg.pushManager.getSubscription();
      if(sub) {
        const {data,error} = await withTimeout(supabase.from('push_subscriptions').select('endpoint').eq('user_id',expected).eq('endpoint',sub.endpoint).maybeSingle());
        if(error) throw error;
        if(!data) { await sub.unsubscribe(); sub = null; }
      }
      if(owner.current !== expected) return;
      sub = sub || await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY).buffer as ArrayBuffer,
      });

      const subJson = sub.toJSON() as any;

      if(owner.current !== expected) return;
      const { error } = await withTimeout(supabase.from("push_subscriptions" as any).upsert({
        user_id: expected,
        endpoint: subJson.endpoint,
        p256dh: subJson.keys.p256dh,
        auth: subJson.keys.auth,
        user_agent: navigator.userAgent.slice(0, 300),
      }, { onConflict: "endpoint" }));

      if (error) throw error;

      if(owner.current === expected) { setSubscribed(true); toast.success("Notificações ativadas!"); }
    } catch (e: any) {
      console.error(e);
      toast.error("Erro ao ativar notificações: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  const unsubscribe = async () => {
    const expected = user?.id;
    if(!expected) return;
    setLoading(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        const {data,error} = await withTimeout(supabase.from('push_subscriptions').delete().eq('user_id',expected).eq('endpoint',sub.endpoint).select('endpoint'));
        if(error) throw error;
        if(!data?.length || owner.current !== expected) throw new Error('Este dispositivo não está vinculado à conta atual.');
        await sub.unsubscribe();
      }
      if(owner.current === expected) { setSubscribed(false); toast.success("Notificações desativadas"); }
    } catch (e: any) {
      toast.error("Erro: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  /** Local notification through the service worker: proves permission +
   *  worker on this device without any server push. */
  const testLocal = async () => {
    if (!supported) { toast.error("Push não suportado neste navegador"); return false; }
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      await withTimeout(navigator.serviceWorker.ready, 8000);
      if (Notification.permission !== "granted") {
        toast.error("Permissão de notificação não concedida neste aparelho");
        return false;
      }
      await reg.showNotification("Nine Pro — teste neste aparelho", {
        body: "Se você viu isto, permissão e service worker estão ok aqui.",
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        data: { url: "/9fit/notificacoes" },
      });
      return true;
    } catch (e: any) {
      toast.error("Teste local falhou: " + e.message);
      return false;
    }
  };

  return {
    supported, unsupportedReason: reason, permission, subscribed, loading,
    subscribe, unsubscribe, testLocal, refresh: checkSubscription,
  };
}
