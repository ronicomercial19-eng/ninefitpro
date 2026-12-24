import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

// Database triggers and cron use the same Vault entry. Never return it to the caller.
export async function verifyPushDispatch(admin: SupabaseClient, req: Request) {
  const token = req.headers.get("x-push-dispatch-secret");
  if (!token || token.length < 32 || token.length > 256) return false;
  const { data, error } = await admin.rpc("fn_fitpro_verify_push", { p_token: token });
  return !error && data === true;
}
