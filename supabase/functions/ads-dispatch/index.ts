import { createClient } from "https://esm.sh/@supabase/supabase-js@2.50.2";
import { saleEvent, validEventOrigin } from "../_shared/adsContract.ts";

// Private scheduler only. Keep both flags off until privacy review and test-event approval.
// The pg_cron job fitpro-ads-dispatch is created inactive; activating it is
// a separate, explicit step after env/secrets are set (names only here):
// ADS_MEASUREMENT, ADS_DISPATCH, ADS_DISPATCH_SECRET (Edge + Vault, equal),
// META_DATASET_ID, META_GRAPH_VERSION, META_CAPI_TOKEN and optionally
// META_EVENT_SOURCE_ORIGIN (https origin of the own domain once it exists)
// and META_TEST_EVENT_CODE (test routing only, never with real orders).
Deno.serve(async request => {
  const env = (key: string) => Deno.env.get(key);
  const secret = env("ADS_DISPATCH_SECRET");
  if (request.method !== "POST" || !secret || secret.length < 32 ||
      request.headers.get("x-dispatch-secret") !== secret) return new Response(null, {status:403});
  const dataset = env("META_DATASET_ID"), version = env("META_GRAPH_VERSION"), token = env("META_CAPI_TOKEN");
  const origin = env("META_EVENT_SOURCE_ORIGIN");
  if (env("ADS_MEASUREMENT") !== "true" || env("ADS_DISPATCH") !== "true" ||
      !dataset || !/^\d+$/.test(dataset) || !version || !/^v\d+\.\d+$/.test(version) || !token ||
      (origin !== undefined && origin !== "" && !validEventOrigin(origin)))
    return new Response(null, {status:503});
  const db = createClient(env("SUPABASE_URL")!, env("SUPABASE_SERVICE_ROLE_KEY")!,
    {auth:{persistSession:false,autoRefreshToken:false}});
  const {data:row,error} = await db.rpc("fn_ads_claim");
  if (error) return new Response(null,{status:503});
  if (!row) return new Response(null,{status:204});
  let sent = false;
  try {
    const test = env("META_TEST_EVENT_CODE");
    const response = await fetch(`https://graph.facebook.com/${version}/${dataset}/events`, {
      method:"POST", redirect:"error", signal:AbortSignal.timeout(10000),
      headers:{"Content-Type":"application/json", Authorization:`Bearer ${token}`},
      body:JSON.stringify({data:[saleEvent({...row, event_origin: origin || null})], ...(test ? {test_event_code:test} : {})}),
    });
    sent = response.ok && (await response.json()).events_received === 1;
  } catch { sent = false; }
  const result = await db.rpc("fn_ads_finish",{p_event:row.event_id,p_attempt:row.attempts,p_sent:sent});
  if (!sent || result.error) console.warn("ads_delivery_unconfirmed", {attempt:row.attempts});
  return new Response(null,{status:sent && !result.error ? 204 : 502});
});
