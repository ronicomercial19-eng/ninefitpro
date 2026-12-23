/**
 * Treino de hoje honesto (checklist 4.2 / 1.5 / 3.5 / 1.7).
 * Fonte única para: dia com exercícios no protocolo semanal, frequência
 * declarada × dias realmente prescritos, duração declarada × estimada e
 * se hoje pode iniciar. Nunca inventa número: rotula a fonte.
 */
export const WEEKDAY_KEYS = ["domingo","segunda","terca","quarta","quinta","sexta","sabado"] as const;
export const WEEKDAY_LABELS: Record<string,string> = { domingo:"domingo", segunda:"segunda", terca:"terça", quarta:"quarta", quinta:"quinta", sexta:"sexta", sabado:"sábado" };

export interface DayExerciseLike { training_day?: string | null }

export function weekdayKeyOf(dateISO: string): string {
  return WEEKDAY_KEYS[new Date(`${dateISO}T12:00:00`).getDay()];
}
/** Segunda-feira (YYYY-MM-DD) da semana da data — p_week_start da RPC. */
export function weekStartOf(dateISO: string): string {
  const d = new Date(`${dateISO}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const p = (n:number)=>String(n).padStart(2,"0");
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
}
export function scheduledWeekdays(exercises: DayExerciseLike[]): string[] {
  const seen = new Set<string>();
  for (const ex of exercises) if (ex.training_day) seen.add(ex.training_day);
  return WEEKDAY_KEYS.filter(k => seen.has(k));
}
export function exercisesForWeekday<T extends DayExerciseLike>(exercises: T[], key: string): T[] {
  return exercises.filter(ex => ex.training_day === key);
}
/** 1.5: frequência declarada não vira fato se só um dia tem exercícios. */
export function frequencyLabel(declared: number|string|null|undefined, exercises: DayExerciseLike[]): string | null {
  const days = scheduledWeekdays(exercises);
  const n = Number(declared);
  const hasDeclared = Number.isFinite(n) && n > 0;
  if (!days.length) return hasDeclared ? `${n}x/sem declarado no protocolo (dias ainda não prescritos)` : null;
  const dayText = days.map(d=>WEEKDAY_LABELS[d]||d).join(", ");
  if (!hasDeclared) return `${days.length}x/sem com exercícios (${dayText})`;
  if (n === days.length) return `${n}x/sem (${dayText})`;
  return `${n}x/sem declarado · ${days.length} dia${days.length>1?"s":""} com exercícios (${dayText}) — conferir com seu profissional`;
}
/** 1.7: tempo declarado pelo aluno ≠ duração estimada da prescrição. */
export function durationLabel(input:{requestedMin?:number|string|null; estimatedMin?:number|string|null}): string | null {
  const req = Number(input.requestedMin), est = Number(input.estimatedMin);
  const hasReq = Number.isFinite(req) && req > 0, hasEst = Number.isFinite(est) && est > 0;
  if (hasReq && hasEst && req !== est) return `${req} min declarados por você · ~${est} min estimados da prescrição`;
  if (hasEst) return `~${est} min estimados da prescrição`;
  if (hasReq) return `${req} min declarados por você`;
  return null;
}
/** 3.5: protocolo semanal sem exercícios hoje = descanso, sem CTA de treino. */
export function startState(input:{exercises:DayExerciseLike[]; todayKey:string; executable:boolean}): {canStart:boolean; isRestDay:boolean; label:string} {
  const split = scheduledWeekdays(input.exercises).length > 0;
  const todayCount = split ? exercisesForWeekday(input.exercises, input.todayKey).length : input.exercises.length;
  if (split && todayCount === 0) return { canStart:false, isRestDay:true, label:"Hoje é dia de descanso — sem treino para iniciar" };
  if (!input.executable) return { canStart:false, isRestDay:false, label:"Prescrição em preparação" };
  return { canStart:true, isRestDay:false, label:"Iniciar treino" };
}
/** Executável HOJE (não só executável em algum dia da semana). */
export function isExecutableToday(training:{training_data?:{exercises?:DayExerciseLike[]}|null}|null|undefined, todayKey:string): boolean {
  const ex = training?.training_data?.exercises;
  if (!Array.isArray(ex) || !ex.length) return false;
  return startState({exercises:ex, todayKey, executable:true}).canStart;
}
/** 4.2: materializar uma vez por data, só com periodização ativa e data não passada. */
export function shouldMaterialize(input:{hasDaily:boolean; date:string; today:string; hasActivePeriodization:boolean; attemptedDates:ReadonlySet<string>}): boolean {
  return !input.hasDaily && input.hasActivePeriodization && input.date >= input.today && !input.attemptedDates.has(input.date);
}
