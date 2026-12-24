import { createClient } from "https://esm.sh/@supabase/supabase-js@2.50.0";
import { classifyScore, loadUserParameters } from "../_shared/pdi.ts";
import {
  inactiveDaysSince,
  isQuietHourSaoPaulo,
  PUSH_SCHEDULER_RESCUE_PREFIX,
  RESCUE_COOLDOWN_DAYS,
  RESCUE_EVENT_TYPE,
  rescueDecision,
  RPE_COOLDOWN_DAYS,
  RPE_EVENT_TYPE,
  rpeAlertDecision,
} from "../_shared/smartNotifications.ts";

// Resgate de sumido + alerta de sobrecarga RPE pro professor.
//
// Dedupe/anti-spam (mapa push + PR #198, sem duplicar o agendador dele):
// - cooldown de 7 dias por aluno no resgate e por aluno+professor no RPE,
//   lido das próprias notifications (event_type + related_id);
// - se o push-scheduler do #198 já resgatou nos últimos 7 dias
//   (event_type push_schedule:resgate_*), aqui não manda outro;
// - silêncio 22h-06h America/Sao_Paulo: nada sai de madrugada;
// - quem nunca treinou não recebe resgate (onboarding é outra porta).
// O insert em notifications acorda o push pelo trigger existente
// (fn_dispatch_push_on_notification), que revalida preferências/silêncio.
//
// Cron: migration 20261224150000 instala o job INATIVO. Ativação só
// pós-merge, com palavra do Roni, e escolhendo UM dono do resgate
// (este ou o push-scheduler do #198) pra não resgatar em dobro.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-smart-notifications-secret",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") {
      return json({ success: false, error: "method_not_allowed" }, 405);
    }

    const schedulerSecret = Deno.env.get("SMART_NOTIFICATIONS_SECRET");
    if (!schedulerSecret || req.headers.get("x-smart-notifications-secret") !== schedulerSecret) {
      return json({ success: false, error: "unauthorized" }, 401);
    }

    const now = new Date();
    if (isQuietHourSaoPaulo(now)) {
      return json({ success: true, skipped_all: "quiet_hours", notifications: 0 });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { data: allAthletes, error: athletesError } = await supabase
      .from("athletes")
      .select("id, name, coach_id, user_id")
      .eq("activated", true);
    if (athletesError) throw athletesError;

    if (!allAthletes || allAthletes.length === 0) {
      return json({ success: true, message: "No athletes found", notifications: 0 });
    }

    let notificationsCreated = 0;
    let errors = 0;
    const skipped: Record<string, number> = {};
    const skip = (reason: string) => {
      skipped[reason] = (skipped[reason] ?? 0) + 1;
    };
    const rescueSince = new Date(now.getTime() - RESCUE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const rpeSince = new Date(now.getTime() - RPE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000).toISOString();

    for (const athlete of allAthletes) {
      // 1. Resgate: inativo há mais de 3 dias, com dedupe/cooldown.
      const { data: lastWorkout } = await supabase
        .from("workout_progress")
        .select("date")
        .eq("aluno_id", athlete.id)
        .order("date", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (athlete.user_id) {
        // Últimos resgates deste aluno (daqui e do push-scheduler #198).
        const { data: recent } = await supabase
          .from("notifications")
          .select("event_type, created_at")
          .eq("user_id", athlete.user_id)
          .gte("created_at", rescueSince)
          .order("created_at", { ascending: false });
        const lastOf = (match: (eventType: string) => boolean) => {
          const row = (recent ?? []).find((n: any) => n.event_type && match(n.event_type));
          return row ? new Date(row.created_at) : null;
        };
        const decision = rescueDecision({
          inactiveDays: inactiveDaysSince(lastWorkout?.date, now),
          lastRescueAt: lastOf((t) => t === RESCUE_EVENT_TYPE),
          lastPushRescueAt: lastOf((t) => t.startsWith(PUSH_SCHEDULER_RESCUE_PREFIX)),
          now,
        });
        if (!decision.send) {
          if (decision.reason && decision.reason !== "active_recently") skip(`resgate_${decision.reason}`);
        } else {
          // notifications.type só aceita info/success/warning/error
          // (check notifications_type_check); "reminder" violava e o
          // insert falhava em silêncio.
          const { error } = await supabase.from("notifications").insert({
            user_id: athlete.user_id,
            title: "Sentimos sua falta!",
            message: "Faz alguns dias que você não treina. Que tal um treino rápido hoje?",
            type: "info",
            event_type: RESCUE_EVENT_TYPE,
            related_table: "athletes",
            related_id: athlete.id,
            action_url: "/9fit/train",
          });
          if (error) errors++;
          else notificationsCreated++;
        }
      }

      // 2. Sobrecarga: RPE alto nos últimos 5 treinos -> alerta ao professor,
      //    no máximo 1x a cada 7 dias por aluno.
      const { data: recentRpe } = await supabase
        .from("workout_progress")
        .select("rpe")
        .eq("aluno_id", athlete.id)
        .not("rpe", "is", null)
        .order("completed_at", { ascending: false })
        .limit(5);

      if (recentRpe && recentRpe.length >= 3) {
        const avgRpe = recentRpe.reduce((s: number, r: any) => s + (r.rpe || 0), 0) / recentRpe.length;

        // PDI-aware: use shared helper to classify avgRpe against THIS user's thresholds
        const userIdForPdi = athlete.user_id;
        const label = userIdForPdi
          ? await classifyScore(supabase, userIdForPdi, (avgRpe / 10) * 100)
          : (avgRpe > 8 ? "intense" : "normal");
        const pdi = userIdForPdi ? await loadUserParameters(supabase, userIdForPdi) : null;
        const sensitive = pdi?.recovery_rate === "slow" || (pdi?.stress_sensitivity ?? 0) >= 7;
        const trigger = label === "intense" || (sensitive && avgRpe >= 7.5);

        if (trigger && !athlete.coach_id) {
          skip("rpe_sem_professor");
        } else if (trigger) {
          const { data: lastAlert } = await supabase
            .from("notifications")
            .select("created_at")
            .eq("user_id", athlete.coach_id)
            .eq("event_type", RPE_EVENT_TYPE)
            .eq("related_id", athlete.id)
            .gte("created_at", rpeSince)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          const decision = rpeAlertDecision({
            trigger,
            lastAlertAt: lastAlert ? new Date(lastAlert.created_at) : null,
            now,
          });
          if (!decision.send) {
            skip(`rpe_${decision.reason}`);
          } else {
            // "alert" também violava notifications_type_check.
            const { error } = await supabase.from("notifications").insert({
              user_id: athlete.coach_id,
              title: `Sobrecarga: ${athlete.name}`,
              message: `RPE médio ${avgRpe.toFixed(1)} (label PDI: ${label}). Considere reduzir intensidade.`,
              type: "warning",
              event_type: RPE_EVENT_TYPE,
              related_table: "athletes",
              related_id: athlete.id,
              action_url: "/app/alunos",
            });
            if (error) errors++;
            else notificationsCreated++;
          }
        }
      }
    }

    return json({
      success: errors === 0,
      notifications: notificationsCreated,
      skipped,
      errors,
      athletes_checked: allAthletes.length,
    });
  } catch (error: any) {
    return json({ success: false, error: error.message }, 500);
  }
});
