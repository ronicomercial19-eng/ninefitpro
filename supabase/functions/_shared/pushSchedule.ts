// Pure scheduler rules for the mapa-push-nine system: which slot is due,
// and whether anti-spam lets it out. No Deno/browser APIs; the
// push-scheduler Edge Function feeds it real rows, tests feed it fixtures.
//
// Mapa rules enforced here (defaults in pushPreferences.ts, configurable
// per student in notification_preferences.pushSchedule):
//   teto 5/dia · silêncio 22h-06h · espaçamento 90min (não-treino)
//   já fez não manda · 3 ignorados seguidos = categoria pausa 7 dias
//   um por vez, prioridade treino > resgate > refeição > água > mente > comercial
// Comercial/recompra ships OFF (category opt-in, decisão do Roni pendente)
// and vencimento is NOT duplicated here (billing-notices owns it).

import type { PushCategory, PushPreferences } from "./pushPreferences.ts";

export type PushSlot =
  | "sync" | "treino_2h" | "treino_hora" | "treino_atrasado"
  | "agua_1" | "agua_2" | "agua_3" | "almoco" | "jantar" | "mente"
  | "fechamento" | "resgate_1" | "resgate_3" | "resgate_7" | "resgate_14"
  | "comercial_recorde";

export interface DuePush {
  slot: PushSlot;
  /** Dedupe key per student per local day, e.g. "2026-12-24:agua_1". */
  slotKey: string;
  category: Exclude<PushCategory, "geral" | "mensagens">;
  title: string;
  body: string;
  /** Deep link: opens already on the 1-tap record for this category. */
  url: string;
  priority: number;
}

/** Real state for one student today, assembled by the Edge Function. */
export interface StudentDayState {
  /** daily_workouts row exists today, or trainingDays includes today. */
  hasWorkoutToday: boolean;
  syncDone: boolean;
  waterMl: number;
  mealsToday: number;
  /** Meal logged at/after 17:00 local (jantar já feito). */
  eveningMealDone: boolean;
  menteDone: boolean;
  trainingStarted: boolean;
  trainingDone: boolean;
  /** Whole local days since last record/open; null = no history yet. */
  daysSinceActivity: number | null;
}

export interface SentPush {
  category: string;
  slotKey: string;
  sentAt: Date;
  /** Read in the inbox OR the student recorded something after it. */
  engaged: boolean;
}

const PRIORITY: Record<DuePush["category"], number> = {
  treino: 60, resgate: 50, refeicao: 40, agua: 30, mente: 20, comercial: 10,
};

export interface LocalClock {
  date: string; // YYYY-MM-DD in the student's timezone
  minutes: number; // minutes since local midnight
  weekday: number; // 0=Sun..6=Sat
}

export function localClock(now: Date, timezone: string): LocalClock {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short",
    }).formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    const weekdays: Record<string, number> = {
      Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
    };
    return {
      date: `${get("year")}-${get("month")}-${get("day")}`,
      minutes: (Number(get("hour")) % 24) * 60 + Number(get("minute")),
      weekday: weekdays[get("weekday")] ?? 1,
    };
  } catch {
    // Invalid timezone: fall back to UTC rather than never sending.
    return {
      date: now.toISOString().slice(0, 10),
      minutes: now.getUTCHours() * 60 + now.getUTCMinutes(),
      weekday: now.getUTCDay(),
    };
  }
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Cron runs every 15min; a slot is due in [slotTime, slotTime+window). */
export const SLOT_WINDOW_MINUTES = 15;
const due = (clock: LocalClock, slotMinutes: number) =>
  clock.minutes >= slotMinutes && clock.minutes < slotMinutes + SLOT_WINDOW_MINUTES;

/**
 * Every slot due right now for this student, highest priority first.
 * "Já fez, não manda" lives here: each slot checks today's real records.
 */
export function duePushes(
  prefs: PushPreferences,
  state: StudentDayState,
  now = new Date(),
): DuePush[] {
  const { schedule } = prefs;
  const clock = localClock(now, prefs.quietHours.timezone);
  const out: DuePush[] = [];
  const add = (
    slot: PushSlot, category: DuePush["category"],
    title: string, body: string, url: string,
  ) => out.push({
    slot, slotKey: `${clock.date}:${slot}`, category, title, body, url,
    priority: PRIORITY[category],
  });

  const trainingDay = state.hasWorkoutToday ||
    (schedule.trainingDays?.includes(clock.weekday) ?? false);

  // Manhã — Sync do dia (só dia de treino ou segunda).
  if (due(clock, toMinutes(schedule.wakeTime)) && !state.syncDone &&
      (trainingDay || clock.weekday === 1)) {
    add("sync", "treino", "Sync do dia",
      "Hoje tem treino. 2 min de Sync e o dia anda.", "/9fit/hub?registro=sync");
  }

  // Treino — exige horário fixo configurado pelo aluno; sem horário,
  // não inventa hora (aluno configura no card de notificações).
  if (schedule.trainingTime && trainingDay && !state.trainingDone) {
    const at = toMinutes(schedule.trainingTime);
    if (due(clock, at - 120)) {
      add("treino_2h", "treino", "Treino em 2h",
        `Treino às ${schedule.trainingTime}. Separa a roupa, come leve, chega.`,
        "/9fit/train");
    }
    if (due(clock, at) && !state.trainingStarted) {
      add("treino_hora", "treino", "Hora do treino",
        "Hora. Abre e começa pelo aquecimento.", "/9fit/train");
    }
    if (due(clock, at + 40) && !state.trainingStarted) {
      add("treino_atrasado", "treino", "Ainda dá",
        "Ainda dá. Sessão curta de 25 min salva o dia.", "/9fit/train");
    }
  }

  // Água — já registrou o bastante, não manda.
  const goal = schedule.waterGoalMl;
  if (due(clock, toMinutes("09:30")) && state.waterMl === 0) {
    add("agua_1", "agua", "Água da manhã",
      "+500 ml agora e metade da manhã tá paga.", "/9fit/hub?registro=agua");
  }
  if (due(clock, toMinutes("14:00")) && state.waterMl < goal * 0.5) {
    add("agua_2", "agua", "Água da tarde",
      `Falta ${goal - state.waterMl} ml. Um copo grande agora.`,
      "/9fit/hub?registro=agua");
  }
  if (due(clock, toMinutes("19:00")) && state.waterMl < goal * 0.8) {
    add("agua_3", "agua", "Fecha a água do dia",
      `Fecha a água do dia: ${goal - state.waterMl} ml.`,
      "/9fit/hub?registro=agua");
  }

  // Refeição — registro em 1 toque no Hub.
  if (due(clock, toMinutes("12:30")) && state.mealsToday === 0) {
    add("almoco", "refeicao", "Almoço",
      "Almoçou? Registra em 1 toque.", "/9fit/hub?registro=refeicao");
  }
  if (due(clock, toMinutes("20:00")) && !state.eveningMealDone) {
    add("jantar", "refeicao", "Jantar",
      "Janta registrada = dia fechado.", "/9fit/hub?registro=refeicao");
  }

  // Mente — pausa do dia.
  if (due(clock, toMinutes("16:00")) && !state.menteDone) {
    add("mente", "mente", "Pausa do dia",
      "Pausa de 2 min. Respira, registra, segue.", "/9fit/hub?registro=mente");
  }

  // Fechamento — só se faltou registro; abre direto no item que falta.
  if (due(clock, toMinutes("21:00"))) {
    const missing = state.waterMl === 0 ? "agua"
      : state.mealsToday === 0 ? "refeicao"
      : !state.menteDone ? "mente"
      : trainingDay && !state.trainingDone ? "treino"
      : null;
    if (missing) {
      const label = { agua: "água", refeicao: "refeição", mente: "pausa", treino: "treino" }[missing];
      add("fechamento", missing, "Fecha o dia",
        `Fecha o dia: falta ${label}. 10 segundos.`,
        missing === "treino" ? "/9fit/train" : `/9fit/hub?registro=${missing}`);
    }
  }

  // Resgate — sumido há exatamente 1/3/7/14 dias, às 10h. Depois de 14,
  // só professor/humano (nada automático).
  if (due(clock, toMinutes("10:00")) && state.daysSinceActivity !== null) {
    const rescue: Record<number, [PushSlot, string, string]> = {
      1: ["resgate_1", "Volta leve", "Ontem passou. Hoje volta leve."],
      3: ["resgate_3", "3 dias fora", "3 dias fora. Sessão curta hoje, sem cobrança."],
      7: ["resgate_7", "Recomeça pelo Sync", "Uma semana. Recomeça pelo Sync, 2 min."],
      14: ["resgate_14", "Porta aberta", "Porta aberta. Quando voltar, o plano te espera."],
    };
    const hit = rescue[state.daysSinceActivity];
    if (hit) add(hit[0], "resgate", hit[1], hit[2], "/9fit/hub");
  }

  return out.sort((a, b) => b.priority - a.priority);
}

export type AntiSpamSkip =
  | "push_disabled" | "category_disabled" | "quiet_hours" | "daily_cap"
  | "min_gap" | "category_paused" | "already_sent" | "comercial_weekly_cap";

/**
 * Server anti-spam gate for one candidate. `history` = this student's
 * scheduled pushes from the last 14 days (newest last or any order).
 */
export function antiSpamDecision(
  prefs: PushPreferences,
  candidate: DuePush,
  history: SentPush[],
  now = new Date(),
): AntiSpamSkip | null {
  if (!prefs.push) return "push_disabled";
  if (!prefs.categories[candidate.category]) return "category_disabled";
  if (history.some((h) => h.slotKey === candidate.slotKey)) return "already_sent";

  const { schedule } = prefs;
  const clock = localClock(now, prefs.quietHours.timezone);

  // Silêncio do mapa (default 22h-06h), sempre vale pro agendado.
  const from = toMinutes(schedule.quietStart);
  const to = toMinutes(schedule.quietEnd);
  const quiet = from === to ? false
    : from < to ? clock.minutes >= from && clock.minutes < to
    : clock.minutes >= from || clock.minutes < to;
  if (quiet) return "quiet_hours";

  const today = history.filter((h) =>
    localClock(h.sentAt, prefs.quietHours.timezone).date === clock.date);
  if (today.length >= schedule.dailyCap) return "daily_cap";

  // Espaçamento mínimo entre push não-treino.
  if (candidate.category !== "treino" && schedule.minGapMinutes > 0) {
    const last = today
      .filter((h) => h.category !== "treino")
      .sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime())[0];
    if (last && now.getTime() - last.sentAt.getTime() < schedule.minGapMinutes * 60_000) {
      return "min_gap";
    }
  }

  // Comercial: teto 1/semana (além de desligado por padrão).
  if (candidate.category === "comercial") {
    const weekAgo = now.getTime() - 7 * 24 * 60 * 60_000;
    if (history.some((h) => h.category === "comercial" && h.sentAt.getTime() > weekAgo)) {
      return "comercial_weekly_cap";
    }
  }

  // Ignorou 3x seguidas na categoria → pausa 7 dias a partir do 3º.
  const inCategory = history
    .filter((h) => h.category === candidate.category)
    .sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime());
  const lastThree = inCategory.slice(0, 3);
  if (lastThree.length === 3 && lastThree.every((h) => !h.engaged)) {
    const pauseUntil = lastThree[0].sentAt.getTime() + 7 * 24 * 60 * 60_000;
    if (now.getTime() < pauseUntil) return "category_paused";
  }

  return null;
}

/**
 * One push per run: highest-priority candidate that passes anti-spam.
 * The rest die with their slot window (não empilha).
 */
export function pickPush(
  prefs: PushPreferences,
  candidates: DuePush[],
  history: SentPush[],
  now = new Date(),
): { push: DuePush | null; skipped: { slot: PushSlot; reason: AntiSpamSkip }[] } {
  const skipped: { slot: PushSlot; reason: AntiSpamSkip }[] = [];
  for (const candidate of candidates) {
    const reason = antiSpamDecision(prefs, candidate, history, now);
    if (!reason) return { push: candidate, skipped };
    skipped.push({ slot: candidate.slot, reason });
  }
  return { push: null, skipped };
}
