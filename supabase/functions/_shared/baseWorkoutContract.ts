export type BaseWorkoutKind = "protocol" | "workout" | "template";
export type BaseWorkoutRef = { kind: BaseWorkoutKind; id: string };
export type BaseWorkoutSource = BaseWorkoutRef & { record: Record<string, unknown> };

export async function compactBaseWorkoutSource(source: BaseWorkoutSource): Promise<BaseWorkoutSource> {
  if (source.kind !== "template") return source;
  const { source_html, ...record } = source.record;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(typeof source_html === "string" ? source_html : ""));
  const source_html_sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  return { ...source, record: { ...record, source_html_sha256 } };
}

export function baseWorkoutRef(raw: unknown): BaseWorkoutRef {
  const value = raw as BaseWorkoutRef;
  if (!value || !["protocol", "workout", "template"].includes(value.kind)
    || typeof value.id !== "string" || !value.id.trim() || value.id.length > 100) {
    throw new Error("Selecione um modelo válido da base.");
  }
  return { kind: value.kind, id: value.id };
}

export function addWorkoutDays(date: string, days: number): string {
  const parsed = new Date(`${date}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error("Escolha uma data válida.");
  }
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

export function validateBaseSchedule<T extends { date: string }>(sessions: T[], windowDays: number, start: string, today: string): T[] {
  if (![7, 30].includes(windowDays) || !sessions.length || sessions.length > windowDays) {
    throw new Error("Selecione até 7 treinos por semana ou 30 para um mês.");
  }
  const end = addWorkoutDays(start, windowDays - 1);
  if (start < today) throw new Error("A data inicial deve ser hoje ou uma data futura.");
  const seen = new Set<string>();
  for (const session of sessions) {
    addWorkoutDays(session.date, 0);
    if (session.date < start || session.date > end || seen.has(session.date)) {
      throw new Error("Escolha uma data diferente para cada sessão, dentro do período selecionado.");
    }
    seen.add(session.date);
  }
  return sessions;
}

export function assertBaseWorkoutDose(source: BaseWorkoutSource, exercises: { reps_range: string; notes?: string }[]) {
  if (source.kind !== "protocol") return;
  const block = source.record.block_9_template as Record<string, unknown> | undefined;
  if (!block) return;
  const type = block.dose_type;
  const main = exercises.filter(item => /principal|bloco\s*9/i.test(item.notes || ""));
  if (type === "duration" && !main.some(item => /\b(s|seg|segundos?|min|minutos?|h|horas?)\b/i.test(item.reps_range))) {
    throw new Error("O protocolo exige duração; a adaptação não confirmou a unidade de tempo.");
  }
  if (type === "distance" && !main.some(item => /\b(m|metros?|km|quilômetros?)\b/i.test(item.reps_range))) {
    throw new Error("O protocolo exige distância; a adaptação não confirmou a unidade.");
  }
}
