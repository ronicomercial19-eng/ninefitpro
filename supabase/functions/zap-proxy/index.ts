import { createClient } from "https://esm.sh/@supabase/supabase-js@2.50.2";
import { coreConfig, makeCoreClient, CoreError, phoneBR, uuid } from "../_shared/coreClient.ts";
import { ensureCoreThread } from "../_shared/coreThread.ts";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization,x-client-info,apikey,content-type", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" };
const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!["GET", "POST"].includes(req.method)) return json(405, { error: "method_not_allowed" });
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json(401, { error: "unauthorized" });
  const url = Deno.env.get("SUPABASE_URL")!;
  const sb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error: authError } = await sb.auth.getUser();
  if (authError || !user || user.is_anonymous) return json(401, { error: "unauthorized" });
  const action = new URL(req.url).searchParams.get("action") || "thread.ensure";
  if (!(action === "thread.ensure" && req.method === "POST" || action === "messages.list" && req.method === "GET" || action === "messages.send" && req.method === "POST")) return json(400, { error: "unknown_action" });
  try {
    const { data: athleteId, error: idError } = await sb.rpc("fn_current_athlete_id");
    if (idError) throw new CoreError(503, "identity_unavailable");
    if (!uuid(athleteId)) throw new CoreError(409, "student_profile_required");
    const { data: athlete, error: athleteError } = await sb.from("athletes").select("id,user_id,name,phone").eq("id", athleteId).single();
    if (athleteError || !athlete || (athlete.user_id && athlete.user_id !== user.id)) throw new CoreError(403, "identity_unavailable");
    const { data: profile, error: profileError } = await admin.from("profiles").select("phone").eq("user_id", user.id).maybeSingle();
    if (profileError) throw new CoreError(503, "identity_unavailable");
    const phone = phoneBR(athlete.phone) ?? phoneBR(profile?.phone);
    if (!phone) throw new CoreError(422, "profile_phone_required");
    let input: any;
    if (action === "messages.send") {
      const raw = await req.text();
      if (new TextEncoder().encode(raw).length > 16_384) throw new CoreError(413, "message_too_large");
      try { input = JSON.parse(raw); } catch { throw new CoreError(400, "invalid_body"); }
      if (input?.expected_user_id !== undefined && input.expected_user_id !== user.id) throw new CoreError(403, "session_changed");
      if (typeof input?.body !== "string" || !input.body.trim() || input.body.length > 4000 || typeof input.external_id !== "string" || !input.external_id.trim() || input.external_id.length > 200) throw new CoreError(422, "invalid_message");
    }
    const core = makeCoreClient(coreConfig(key => Deno.env.get(key)));
    const identity = { ...athlete, user_id: user.id, phone };
    let thread = await ensureCoreThread(admin, core, identity);
    if (action === "thread.ensure") return json(200, { thread_id: thread.id });
    const requestMessages = async () => {
      const path = "/api/public/zap/threads/" + thread.id + "/messages";
      if (action === "messages.list") {
        const result = await core("zap-api", path + "?limit=100");
        if (!Array.isArray(result.messages)) throw new CoreError(502, "invalid_core_response");
        return { messages: result.messages };
      }
      return await core("zap-api", path, "POST", { body: input.body, external_id: input.external_id, sender_type: "user" });
    };
    try {
      return json(200, await requestMessages());
    } catch (error) {
      if (!(error instanceof CoreError) || error.status !== 404) throw error;
      thread = await ensureCoreThread(admin, core, identity, true);
      return json(200, await requestMessages());
    }
  } catch (error) {
    const status = error instanceof CoreError ? error.status : 502;
    const code = error instanceof CoreError ? error.code : "core_unavailable";
    // Authentication failures upstream indicate service configuration, not an expired student session.
    const publicStatus = status === 401 || status === 403 ? 503 : status === 404 ? 502 : status;
    try { await admin.from("integration_events_log").insert({ source: "core-os", event_type: "chat.error", entity_type: "user", entity_id: user.id, payload: { action, status, code }, delivered: false }); } catch { /* best effort */ }
    return json(publicStatus, { error: code });
  }
});
