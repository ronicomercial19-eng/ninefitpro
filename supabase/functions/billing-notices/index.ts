import { createClient } from "https://esm.sh/@supabase/supabase-js@2.50.2";
import { createBillingNoticesHandler } from "../_shared/billingNotices.ts";

// Cron-only (pg_cron a cada 15 min, x-job-token conferido no handler,
// mesmo padrão do infinitepay-reconcile). verify_jwt=false no config.toml.
const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
Deno.serve(createBillingNoticesHandler({
  db,
  fetcher: fetch,
  resendApiKey: Deno.env.get("RESEND_API_KEY"),
  fromEmail: Deno.env.get("BILLING_FROM_EMAIL") || Deno.env.get("SUPPORT_FROM_EMAIL"),
}));
