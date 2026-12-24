// Pure push-preference rules shared by the web app and the send-push
// Edge Function. No Deno/browser APIs here so both sides (and tests) can
// import the same source of truth.

export type PushCategory =
  | "treino" | "refeicao" | "agua" | "mente" | "resgate" | "mensagens" | "comercial" | "geral";

/**
 * Anti-spam + schedule config for the server scheduler (mapa-push-nine).
 * Stored inside profiles.notification_preferences.pushSchedule; every field
 * is optional there and falls back to the mapa defaults below.
 * Comercial/recompra stays OFF by default until Roni decides to turn it on:
 * it only sends when the student explicitly enables the category.
 */
export interface PushScheduleConfig {
  /** Fixed training time "HH:MM"; null = treino -2h/na hora/atrasado off. */
  trainingTime: string | null;
  /** Weekdays (0=Sun..6=Sat) with training; null = trust daily_workouts. */
  trainingDays: number[] | null;
  wakeTime: string;
  dailyCap: number;
  /** Mapa silence window for scheduled pushes (always on, configurable). */
  quietStart: string;
  quietEnd: string;
  minGapMinutes: number;
  waterGoalMl: number;
}

export const DEFAULT_PUSH_SCHEDULE: PushScheduleConfig = {
  trainingTime: null,
  trainingDays: null,
  wakeTime: "07:00",
  dailyCap: 5,
  quietStart: "22:00",
  quietEnd: "06:00",
  minGapMinutes: 90,
  waterGoalMl: 2000,
};

export interface PushPreferences {
  push: boolean;
  categories: Record<Exclude<PushCategory, "geral">, boolean>;
  quietHours: { enabled: boolean; start: string; end: string; timezone: string };
  schedule: PushScheduleConfig;
}

export const DEFAULT_PUSH_PREFERENCES: PushPreferences = {
  push: true,
  categories: {
    treino: true, refeicao: true, agua: true, mente: true,
    resgate: true, mensagens: true, comercial: false,
  },
  quietHours: { enabled: false, start: "22:00", end: "07:00", timezone: "America/Sao_Paulo" },
  schedule: { ...DEFAULT_PUSH_SCHEDULE },
};

const time = (value: unknown, fallback: string) =>
  typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback;

const isTime = (value: unknown): value is string =>
  typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

const boundedInt = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : fallback;

/** Merge stored pushSchedule over the mapa defaults. */
export function normalizePushSchedule(raw: unknown): PushScheduleConfig {
  const source = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const days = Array.isArray(source.trainingDays)
    ? [...new Set(source.trainingDays.filter(
        (d): d is number => typeof d === "number" && Number.isInteger(d) && d >= 0 && d <= 6,
      ))]
    : null;
  return {
    trainingTime: isTime(source.trainingTime) ? source.trainingTime : null,
    trainingDays: days && days.length ? days : null,
    wakeTime: time(source.wakeTime, DEFAULT_PUSH_SCHEDULE.wakeTime),
    dailyCap: boundedInt(source.dailyCap, DEFAULT_PUSH_SCHEDULE.dailyCap, 1, 10),
    quietStart: time(source.quietStart, DEFAULT_PUSH_SCHEDULE.quietStart),
    quietEnd: time(source.quietEnd, DEFAULT_PUSH_SCHEDULE.quietEnd),
    minGapMinutes: boundedInt(source.minGapMinutes, DEFAULT_PUSH_SCHEDULE.minGapMinutes, 0, 720),
    waterGoalMl: boundedInt(source.waterGoalMl, DEFAULT_PUSH_SCHEDULE.waterGoalMl, 250, 6000),
  };
}

/** Merge whatever is stored in profiles.notification_preferences over defaults. */
export function normalizePushPreferences(raw: unknown): PushPreferences {
  const source = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const categories = (source.pushCategories ?? source.categories ?? {}) as Record<string, unknown>;
  const quiet = (source.quietHours ?? {}) as Record<string, unknown>;
  return {
    push: source.push !== false,
    categories: {
      treino: categories.treino !== false,
      refeicao: categories.refeicao !== false,
      agua: categories.agua !== false,
      mente: categories.mente !== false,
      resgate: categories.resgate !== false,
      mensagens: categories.mensagens !== false,
      // Comercial is opt-in only (decisão do Roni pendente): default OFF,
      // unlike the training categories above.
      comercial: categories.comercial === true,
    },
    quietHours: {
      enabled: quiet.enabled === true,
      start: time(quiet.start, DEFAULT_PUSH_PREFERENCES.quietHours.start),
      end: time(quiet.end, DEFAULT_PUSH_PREFERENCES.quietHours.end),
      timezone: typeof quiet.timezone === "string" && quiet.timezone
        ? quiet.timezone
        : DEFAULT_PUSH_PREFERENCES.quietHours.timezone,
    },
    schedule: normalizePushSchedule(source.pushSchedule),
  };
}

/** Shape persisted inside profiles.notification_preferences (keeps other keys). */
export function serializePushPreferences(prefs: PushPreferences) {
  return {
    push: prefs.push,
    pushCategories: { ...prefs.categories },
    quietHours: { ...prefs.quietHours },
    pushSchedule: { ...prefs.schedule },
  };
}

const fold = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function classifyPushCategory(input: {
  type?: string | null;
  title?: string | null;
  message?: string | null;
  action_url?: string | null;
}): PushCategory {
  // Scheduler notifications carry the exact slot in type
  // (push_schedule:<slot>); trust it over keyword guessing.
  const parsed = /^push_schedule:([a-z_0-9]+)(?::([a-z]+))?/.exec(input.type ?? "");
  const slot = parsed?.[1] ?? "";
  // fechamento carries its missing-item category: push_schedule:fechamento:agua
  if (parsed?.[2] && ["treino", "refeicao", "agua", "mente", "resgate", "comercial"].includes(parsed[2])) {
    return parsed[2] as PushCategory;
  }
  if (slot.startsWith("agua")) return "agua";
  if (slot.startsWith("refeicao") || slot === "almoco" || slot === "jantar") return "refeicao";
  if (slot.startsWith("mente")) return "mente";
  if (slot.startsWith("resgate")) return "resgate";
  if (slot.startsWith("comercial")) return "comercial";
  if (slot.startsWith("treino") || slot === "sync") return "treino";
  const text = fold(`${input.type ?? ""} ${input.title ?? ""} ${input.message ?? ""} ${input.action_url ?? ""}`);
  if (/agua|hidrat/.test(text)) return "agua";
  if (/refeicao|dieta|nutri|alimento|comida/.test(text)) return "refeicao";
  if (/pausa mental|mente|respira/.test(text)) return "mente";
  if (/mensagem|profissional|equipe|zap|chat/.test(text)) return "mensagens";
  // No keyword rule for comercial: billing/vencimento notices (separate
  // flow) must never be swallowed by the comercial opt-in default.
  if (/treino|periodiza|protocolo|sessao|workout|train/.test(text)) return "treino";
  return "geral";
}

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** True when `now` falls inside the quiet window in the stored timezone. */
export function isQuietHour(prefs: PushPreferences, now = new Date()): boolean {
  const { enabled, start, end, timezone } = prefs.quietHours;
  if (!enabled || start === end) return false;
  let current: number;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(now);
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
    current = hour * 60 + minute;
  } catch {
    return false; // invalid timezone never silently swallows a push
  }
  const from = minutes(start), to = minutes(end);
  return from < to ? current >= from && current < to : current >= from || current < to;
}

/** Why a push must not be delivered now, or null when it may go out. */
export function pushSkipReason(
  prefs: PushPreferences,
  category: PushCategory,
  now = new Date(),
): "push_disabled" | "category_disabled" | "quiet_hours" | null {
  if (!prefs.push) return "push_disabled";
  if (category !== "geral" && !prefs.categories[category]) return "category_disabled";
  if (isQuietHour(prefs, now)) return "quiet_hours";
  return null;
}

/** Only internal app routes may be a push deep link. */
export function safePushUrl(value: unknown): string {
  return typeof value === "string" && /^\/(?:9fit|app)(?:\/|[?#]|$)/.test(value) && !value.includes("\\")
    ? value
    : "/9fit/notificacoes";
}
