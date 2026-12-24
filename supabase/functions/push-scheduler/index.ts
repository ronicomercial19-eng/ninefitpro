import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { normalizePushPreferences } from "../_shared/pushPreferences.ts";
import {
  duePushes, localClock, pickPush,
  type SentPush, type StudentDayState,
} from "../_shared/pushSchedule.ts";

// Mapa push scheduler (mapa-push-nine): pg_cron calls this every 15min
// with x-push-dispatch-secret (same Vault/Edge secret send-push uses).
// For each student with a push subscription it evaluates the due slot
// against today's real records ("já fez, não manda"), applies server
// anti-spam (teto/silêncio/espaçamento/pausa — pushSchedule.ts), claims
// the slot in push_dispatch_log (unique per student/day/slot), then
// inserts the inbox notification; the existing trigger dispatches it
// through send-push, which re-checks category/quiet preferences.
//
// Comercial/recompra is OFF by default (category opt-in, decisão do Roni
// pendente) and vencimento is not duplicated here (billing-notices).

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status, headers: { "Content-Type": "application/json" },
  });

const secretMatches = (given: string | null, expected: string | undefined) => {
  if (!given || !expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
};

const dayMs = 24 * 60 * 60_000;
const datePlus = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / dayMs);

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
  if (!secretMatches(req.headers.get("x-push-dispatch-secret"),
      Deno.env.get("PUSH_DISPATCH_SECRET"))) {
    return json(401, { error: "unauthorized" });
  }
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return json(503, { error: "not_configured" });
  const admin = createClient(supabaseUrl, serviceRoleKey);
  const now = new Date();
  // Business dates are America/Sao_Paulo (businessDate in the app); fetch a
  // window around it and filter per student timezone in memory.
  const today = localClock(now, "America/Sao_Paulo").date;
  const sinceDate = datePlus(today, -15);
  const sinceTs = new Date(now.getTime() - 15 * dayMs).toISOString();

  try {
    const { data: subs, error: subsError } = await admin
      .from("push_subscriptions").select("user_id").limit(5000);
    if (subsError) throw subsError;
    const userIds = [...new Set((subs ?? []).map((s) => s.user_id))];
    if (!userIds.length) return json(200, { success: true, students: 0, sent: 0 });

    const [profiles, athletes, log] = await Promise.all([
      admin.from("profiles").select("user_id, notification_preferences")
        .in("user_id", userIds),
      admin.from("athletes").select("id, user_id").in("user_id", userIds),
      admin.from("push_dispatch_log")
        .select("user_id, category, slot_key, sent_at, notification_id")
        .in("user_id", userIds).gte("sent_at", sinceTs),
    ]);
    for (const r of [profiles, athletes, log]) if (r.error) throw r.error;

    const athleteByUser = new Map<string, string>();
    for (const a of athletes.data ?? []) {
      if (a.user_id && !athleteByUser.has(a.user_id)) athleteByUser.set(a.user_id, a.id);
    }
    const athleteIds = [...athleteByUser.values()];

    const [hydration, nutrition, executions, dailyWorkouts, checkins, quick, readState] =
      await Promise.all([
        admin.from("hydration_logs").select("athlete_id, log_date, amount_ml, created_at")
          .in("athlete_id", athleteIds).gte("log_date", sinceDate),
        admin.from("nutrition_logs").select("athlete_id, date, created_at")
          .in("athlete_id", athleteIds).gte("date", sinceDate),
        admin.from("workout_executions")
          .select("athlete_id, workout_date, status, started_at, completed_at, created_at")
          .in("athlete_id", athleteIds).gte("workout_date", sinceDate),
        admin.from("daily_workouts").select("athlete_id, workout_date")
          .in("athlete_id", athleteIds).gte("workout_date", datePlus(today, -1))
          .lte("workout_date", datePlus(today, 1)),
        admin.from("daily_checkins").select("athlete_id, checkin_date, created_at")
          .in("athlete_id", athleteIds).gte("checkin_date", sinceDate),
        admin.from("master_registry").select("user_id, payload, created_at")
          .in("user_id", userIds).eq("source", "fitpro_hub_quick")
          .gte("created_at", sinceTs),
        (log.data ?? []).some((l) => l.notification_id)
          ? admin.from("notifications").select("id, is_read")
              .in("id", (log.data ?? []).map((l) => l.notification_id).filter(Boolean))
          : Promise.resolve({ data: [], error: null }),
      ]);
    for (const r of [hydration, nutrition, executions, dailyWorkouts, checkins, quick, readState]) {
      if (r.error) throw r.error;
    }
    const isRead = new Map((readState.data ?? []).map((n) => [n.id, n.is_read === true]));
    const prefsByUser = new Map((profiles.data ?? [])
      .map((p) => [p.user_id, normalizePushPreferences(p.notification_preferences)]));

    let sent = 0;
    const skipped: Record<string, number> = {};
    for (const userId of userIds) {
      const prefs = prefsByUser.get(userId) ?? normalizePushPreferences(null);
      if (!prefs.push) continue;
      const athleteId = athleteByUser.get(userId);
      const clock = localClock(now, prefs.quietHours.timezone);
      const localToday = clock.date;

      const water = (hydration.data ?? []).filter((r) => r.athlete_id === athleteId);
      const meals = (nutrition.data ?? []).filter((r) => r.athlete_id === athleteId);
      const execs = (executions.data ?? []).filter((r) => r.athlete_id === athleteId);
      const checks = (checkins.data ?? []).filter((r) => r.athlete_id === athleteId);
      const quickMine = (quick.data ?? []).filter((r) => r.user_id === userId);
      const menteToday = quickMine.some((r) => {
        const p = r.payload as { category?: string; date?: string } | null;
        return p?.category === "Mente" && p?.date === localToday;
      });

      // Last activity across every real record (resgate + engaged check).
      const activityDates = [
        ...water.map((r) => r.log_date), ...meals.map((r) => r.date),
        ...execs.map((r) => r.workout_date), ...checks.map((r) => r.checkin_date),
        ...quickMine.map((r) => (r.payload as { date?: string } | null)?.date ?? ""),
      ].filter((d) => d && d <= localToday).sort();
      const lastActivity = activityDates.at(-1);
      const activityTs = [
        ...water.map((r) => r.created_at), ...meals.map((r) => r.created_at),
        ...execs.map((r) => r.completed_at ?? r.created_at),
        ...checks.map((r) => r.created_at), ...quickMine.map((r) => r.created_at),
      ].filter(Boolean).map((t) => Date.parse(t as string));

      const state: StudentDayState = {
        hasWorkoutToday: (dailyWorkouts.data ?? []).some(
          (r) => r.athlete_id === athleteId && r.workout_date === localToday),
        syncDone: checks.some((r) => r.checkin_date === localToday),
        waterMl: water.filter((r) => r.log_date === localToday)
          .reduce((sum, r) => sum + Number(r.amount_ml || 0), 0),
        mealsToday: meals.filter((r) => r.date === localToday).length,
        eveningMealDone: meals.some((r) => r.date === localToday && r.created_at &&
          localClock(new Date(r.created_at), prefs.quietHours.timezone).minutes >= 17 * 60),
        menteDone: menteToday,
        trainingStarted: execs.some((r) => r.workout_date === localToday &&
          (r.started_at || r.status === "in_progress" || r.status === "completed")),
        trainingDone: execs.some((r) => r.workout_date === localToday &&
          r.status === "completed"),
        daysSinceActivity: lastActivity ? daysBetween(lastActivity, localToday) : null,
      };

      const history: SentPush[] = (log.data ?? [])
        .filter((l) => l.user_id === userId)
        .map((l) => ({
          category: l.category,
          slotKey: l.slot_key,
          sentAt: new Date(l.sent_at),
          engaged: (l.notification_id ? isRead.get(l.notification_id) === true : false) ||
            activityTs.some((t) => t > Date.parse(l.sent_at)),
        }));

      const { push, skipped: reasons } = pickPush(
        prefs, duePushes(prefs, state, now), history, now);
      for (const r of reasons) skipped[r.reason] = (skipped[r.reason] ?? 0) + 1;
      if (!push) continue;

      // Claim the slot first: unique(user_id, slot_key) makes concurrent
      // cron runs and retries send at most once.
      const { data: claim, error: claimError } = await admin
        .from("push_dispatch_log")
        .insert({ user_id: userId, category: push.category, slot_key: push.slotKey })
        .select("id").single();
      if (claimError) {
        if (claimError.code !== "23505") console.error("push-scheduler: claim failed", claimError.code);
        continue;
      }
      const eventType = push.slot === "fechamento"
        ? `push_schedule:fechamento:${push.category}`
        : `push_schedule:${push.slot}`;
      const { data: notification, error: notificationError } = await admin
        .from("notifications")
        .insert({
          user_id: userId, title: push.title, message: push.body,
          type: "info", event_type: eventType, action_url: push.url,
        })
        .select("id").single();
      if (notificationError || !notification) {
        console.error("push-scheduler: notification insert failed", notificationError?.code);
        await admin.from("push_dispatch_log").delete().eq("id", claim.id);
        continue;
      }
      await admin.from("push_dispatch_log")
        .update({ notification_id: notification.id }).eq("id", claim.id);
      sent += 1;
    }

    return json(200, { success: true, students: userIds.length, sent, skipped });
  } catch (error) {
    console.error("push-scheduler failed", error);
    return json(500, { error: "push_scheduler_failed" });
  }
});
