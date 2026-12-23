// Pure push-preference rules shared by the web app and the send-push
// Edge Function. No Deno/browser APIs here so both sides (and tests) can
// import the same source of truth.

export type PushCategory = "treino" | "refeicao" | "agua" | "mensagens" | "geral";

export interface PushPreferences {
  push: boolean;
  categories: Record<Exclude<PushCategory, "geral">, boolean>;
  quietHours: { enabled: boolean; start: string; end: string; timezone: string };
}

export const DEFAULT_PUSH_PREFERENCES: PushPreferences = {
  push: true,
  categories: { treino: true, refeicao: true, agua: true, mensagens: true },
  quietHours: { enabled: false, start: "22:00", end: "07:00", timezone: "America/Sao_Paulo" },
};

const time = (value: unknown, fallback: string) =>
  typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback;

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
      mensagens: categories.mensagens !== false,
    },
    quietHours: {
      enabled: quiet.enabled === true,
      start: time(quiet.start, DEFAULT_PUSH_PREFERENCES.quietHours.start),
      end: time(quiet.end, DEFAULT_PUSH_PREFERENCES.quietHours.end),
      timezone: typeof quiet.timezone === "string" && quiet.timezone
        ? quiet.timezone
        : DEFAULT_PUSH_PREFERENCES.quietHours.timezone,
    },
  };
}

/** Shape persisted inside profiles.notification_preferences (keeps other keys). */
export function serializePushPreferences(prefs: PushPreferences) {
  return {
    push: prefs.push,
    pushCategories: { ...prefs.categories },
    quietHours: { ...prefs.quietHours },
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
  const text = fold(`${input.type ?? ""} ${input.title ?? ""} ${input.message ?? ""} ${input.action_url ?? ""}`);
  if (/agua|hidrat/.test(text)) return "agua";
  if (/refeicao|dieta|nutri|alimento|comida/.test(text)) return "refeicao";
  if (/mensagem|profissional|equipe|zap|chat/.test(text)) return "mensagens";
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
