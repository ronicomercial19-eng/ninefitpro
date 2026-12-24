// Pure dedupe/anti-spam rules for the smart-notifications Edge Function.
//
// Alinhado ao mapa push (mapa-push-nine.md) e ao PR #198
// (feat/nota9-push-agendador), sem duplicar o agendador dele:
// - O resgate do mapa (sumiu 1/3/7/14 dias às 10h) é do push-scheduler
//   do #198, que insere notifications com event_type
//   "push_schedule:resgate_<dias>". Se um desses saiu nos últimos
//   7 dias, o smart-notifications NÃO manda outro resgate por cima.
// - Silêncio 22h-06h (America/Sao_Paulo) vale para os dois avisos.
// - Cooldown de 7 dias por aluno (resgate) e por aluno+professor
//   (alerta de sobrecarga RPE): cron diário nunca vira spam diário.
// - Quem nunca treinou não recebe resgate: sem histórico não é
//   "sumido", é onboarding (outra porta). O #198 segue a mesma regra
//   (daysSinceActivity null = sem resgate).

export const RESCUE_EVENT_TYPE = "smart_notifications:resgate";
export const RPE_EVENT_TYPE = "smart_notifications:rpe_overload";
export const PUSH_SCHEDULER_RESCUE_PREFIX = "push_schedule:resgate";
export const RESCUE_COOLDOWN_DAYS = 7;
export const RPE_COOLDOWN_DAYS = 7;
/** Resgate só depois de mais de 3 dias sem treino (regra original). */
export const RESCUE_MIN_INACTIVE_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

export type RescueSkip =
  | "no_history"
  | "active_recently"
  | "push_scheduler_recent"
  | "cooldown";

export interface RescueInput {
  /** Whole days since the last workout date; null = never trained. */
  inactiveDays: number | null;
  /** Last smart-notifications rescue sent to this student. */
  lastRescueAt: Date | null;
  /** Last #198 push-scheduler rescue (event_type push_schedule:resgate_*). */
  lastPushRescueAt: Date | null;
  now?: Date;
}

export function rescueDecision(
  input: RescueInput,
): { send: boolean; reason: RescueSkip | null } {
  const now = input.now ?? new Date();
  if (input.inactiveDays === null) return { send: false, reason: "no_history" };
  if (input.inactiveDays <= RESCUE_MIN_INACTIVE_DAYS) {
    return { send: false, reason: "active_recently" };
  }
  if (
    input.lastPushRescueAt &&
    now.getTime() - input.lastPushRescueAt.getTime() < RESCUE_COOLDOWN_DAYS * DAY_MS
  ) {
    return { send: false, reason: "push_scheduler_recent" };
  }
  if (
    input.lastRescueAt &&
    now.getTime() - input.lastRescueAt.getTime() < RESCUE_COOLDOWN_DAYS * DAY_MS
  ) {
    return { send: false, reason: "cooldown" };
  }
  return { send: true, reason: null };
}

export function rpeAlertDecision(input: {
  trigger: boolean;
  /** Last overload alert for this student sent to this coach. */
  lastAlertAt: Date | null;
  now?: Date;
}): { send: boolean; reason: "no_trigger" | "cooldown" | null } {
  const now = input.now ?? new Date();
  if (!input.trigger) return { send: false, reason: "no_trigger" };
  if (
    input.lastAlertAt &&
    now.getTime() - input.lastAlertAt.getTime() < RPE_COOLDOWN_DAYS * DAY_MS
  ) {
    return { send: false, reason: "cooldown" };
  }
  return { send: true, reason: null };
}

/** Mapa push: silêncio 22h-06h em America/Sao_Paulo, sem exceção aqui. */
export function isQuietHourSaoPaulo(now = new Date()): boolean {
  try {
    const hour = Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "America/Sao_Paulo",
        hour: "2-digit",
        hourCycle: "h23",
      }).format(now),
    ) % 24;
    return hour >= 22 || hour < 6;
  } catch {
    return false;
  }
}

/** Whole days between a YYYY-MM-DD workout date and today (UTC dates). */
export function inactiveDaysSince(
  lastWorkoutDate: string | null | undefined,
  now = new Date(),
): number | null {
  if (!lastWorkoutDate) return null;
  const last = Date.parse(`${lastWorkoutDate.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(last)) return null;
  const today = Date.parse(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
  return Math.floor((today - last) / DAY_MS);
}
