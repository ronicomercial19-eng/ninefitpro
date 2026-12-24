import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import * as webpush from "npm:web-push";
import {
  classifyPushCategory,
  normalizePushPreferences,
  pushSkipReason,
  safePushUrl,
} from "../_shared/pushPreferences.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-push-dispatch-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const secretMatches = (given: string | null, expected: string | undefined) => {
  if (!given || !expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");

  if (!supabaseUrl || !serviceRoleKey || !publicKey || !privateKey) {
    console.error("send-push: missing configuration");
    return json(503, { error: "push_not_configured" });
  }

  // Internal dispatch (DB trigger / jobs) authenticates with the dispatch
  // secret alone; a browser call must carry the recipient's own JWT.
  const internalDispatch = secretMatches(
    req.headers.get("x-push-dispatch-secret"),
    Deno.env.get("PUSH_DISPATCH_SECRET"),
  );

  let callerId: string | undefined;
  if (!internalDispatch) {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json(401, { error: "unauthorized" });
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: claims, error: claimsError } = await userClient.auth.getClaims(
      authHeader.slice("Bearer ".length),
    );
    callerId = claims?.claims?.sub as string | undefined;
    if (claimsError || !callerId) return json(401, { error: "unauthorized" });
  }

  try {
    const body = await req.json().catch(() => null);
    const admin = createClient(supabaseUrl, serviceRoleKey);

    // Explicit self-test: JWT caller, only their own devices, bypasses
    // category/quiet filters. This is the app-closed proof on one phone
    // without ever pushing to another student.
    const isTest = body?.test === true;
    let recipientId: string;
    let payload: string;

    if (isTest) {
      if (!callerId) return json(403, { error: "test_requires_user_jwt" });
      recipientId = callerId;
      payload = JSON.stringify({
        title: "Nine Pro — teste de push",
        body: "Push do servidor chegou neste aparelho.",
        url: "/9fit/notificacoes",
      });
    } else {
      const notificationId = typeof body?.notification_id === "string" ? body.notification_id : null;
      if (!notificationId) return json(400, { error: "notification_id_required" });

      const { data: notification, error: notificationError } = await admin
        .from("notifications")
        .select("id, user_id, type, event_type, title, message, action_url")
        .eq("id", notificationId)
        .single();
      if (notificationError || !notification) return json(404, { error: "notification_not_found" });
      if (!internalDispatch && notification.user_id !== callerId) {
        return json(403, { error: "forbidden" });
      }
      recipientId = notification.user_id;

      const { data: profile } = await admin
        .from("profiles")
        .select("notification_preferences")
        .eq("user_id", recipientId)
        .maybeSingle();
      const prefs = normalizePushPreferences(profile?.notification_preferences);
      const skipped = pushSkipReason(prefs, classifyPushCategory({
        ...notification, type: notification.event_type ?? notification.type,
      }));
      if (skipped) return json(200, { success: true, sent: 0, removed: 0, skipped });

      payload = JSON.stringify({
        title: String(notification.title ?? "9FIT").slice(0, 150),
        body: String(notification.message ?? "").slice(0, 1000),
        url: safePushUrl(notification.action_url),
        notification_id: notification.id,
      });
    }

    webpush.setVapidDetails(
      Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@9fit.app",
      publicKey,
      privateKey,
    );

    // Column is `auth` in the live schema (types.ts), not `auth_key`:
    // selecting auth_key made every delivery fail before this fix.
    const { data: subscriptions, error: subscriptionsError } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("user_id", recipientId);
    if (subscriptionsError) throw subscriptionsError;

    let sent = 0;
    let removed = 0;
    for (const subscription of subscriptions ?? []) {
      try {
        await webpush.sendNotification({
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        }, payload, { TTL: 24 * 60 * 60, urgency: "normal" });
        sent += 1;
      } catch (error) {
        const statusCode = (error as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await admin.from("push_subscriptions").delete().eq("id", subscription.id);
          removed += 1;
        } else {
          console.error("send-push: delivery failed", { statusCode });
        }
      }
    }

    return json(200, { success: true, sent, removed });
  } catch (error) {
    console.error("send-push failed", error);
    return json(500, { error: "push_delivery_failed" });
  }
});
