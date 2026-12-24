import { createClient } from "https://esm.sh/@supabase/supabase-js@2.117.2";
import { cors, json } from "../_shared/professorRequest.ts";

// Feedback do aluno sobre um ajuste já entregue (TrainingAdjustmentBanner).
// Padrão das irmãs training-adjustment-*: auth obrigatória no handler e
// escrita via service role, porque training_adjustment_feedback tem RLS com
// revoke para anon/authenticated (migration lote_7). Sem orçamento paid:
// não é geração IA/conteúdo, é o registro da resposta do aluno — mas a
// posse é conferida: só o atleta dono da recomendação pode responder.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST")
    return json({ success: false, error: "method_not_allowed" }, 405);

  const token = req.headers.get("Authorization");
  if (!token?.startsWith("Bearer "))
    return json({ success: false, error: "unauthorized" }, 401);

  const url = Deno.env.get("SUPABASE_URL")!;
  const authClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: token } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: auth, error: authError } = await authClient.auth.getUser(
    token.slice(7),
  );
  if (authError || !auth.user || auth.user.is_anonymous)
    return json({ success: false, error: "unauthorized" }, 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ success: false, error: "invalid_body" }, 400);
  }
  const recommendationId = body.recommendation_id;
  const accepted = body.accepted;
  const rating = body.rating ?? null;
  if (typeof recommendationId !== "string" || !UUID.test(recommendationId))
    return json({ success: false, error: "invalid_recommendation" }, 400);
  if (typeof accepted !== "boolean")
    return json({ success: false, error: "invalid_accepted" }, 400);
  if (
    rating !== null &&
    (typeof rating !== "number" ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5)
  )
    return json({ success: false, error: "invalid_rating" }, 400);
  const notes =
    typeof body.notes === "string" ? body.notes.trim().slice(0, 2000) : null;
  const outcome =
    typeof body.outcome === "string"
      ? body.outcome.trim().slice(0, 200)
      : null;

  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: recommendation, error: recError } = await db
    .from("training_adjustment_recommendations")
    .select("id,athlete_id")
    .eq("id", recommendationId)
    .maybeSingle();
  if (recError)
    return json({ success: false, error: "recommendation_unavailable" }, 503);
  if (!recommendation)
    return json({ success: false, error: "recommendation_not_found" }, 404);

  const { data: athlete, error: athleteError } = await db
    .from("athletes")
    .select("id,user_id")
    .eq("id", recommendation.athlete_id)
    .maybeSingle();
  if (athleteError || !athlete)
    return json({ success: false, error: "athlete_unavailable" }, 503);

  if (athlete.user_id !== auth.user.id) {
    const { data: link, error: linkError } = await db
      .from("athlete_auth_link")
      .select("id")
      .eq("athlete_id", athlete.id)
      .eq("user_id", auth.user.id)
      .limit(1)
      .maybeSingle();
    if (linkError)
      return json({ success: false, error: "athlete_unavailable" }, 503);
    if (!link)
      return json({ success: false, error: "feedback_forbidden" }, 403);
  }

  const { data: feedback, error: saveError } = await db
    .from("training_adjustment_feedback")
    .upsert(
      {
        recommendation_id: recommendation.id,
        athlete_id: athlete.id,
        accepted,
        rating,
        outcome: outcome || null,
        notes: notes || null,
      },
      { onConflict: "recommendation_id,athlete_id" },
    )
    .select("id,recommendation_id,athlete_id,accepted,rating,outcome,created_at")
    .single();
  if (saveError)
    return json({ success: false, error: "feedback_unavailable" }, 503);

  return json({ success: true, feedback });
});
