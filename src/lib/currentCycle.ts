/**
 * Ciclo atual do Planejamento (item 4.4).
 *
 * Duas fontes reais, nesta ordem:
 * 1. ciclo nativo publicado pelo profissional (student_training_cycles);
 * 2. periodização ativa (vw_athlete_periodizacao_ativa — mesma fonte do
 *    PlanejamentoPro e do relógio do plano), da qual o ciclo atual é
 *    DERIVADO e rotulado como derivado.
 * Sem nenhuma das duas, o estado é "nenhum" — nunca inventar ciclo, data
 * ou semana. Semana/total só aparecem quando a fonte os informa.
 */

export type PublishedCycle = {
  id?: string;
  title?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  weeks?: number | null;
};

export type ActivePeriodization = {
  plan_name?: string | null;
  current_phase?: string | null;
  current_week_index?: number | null;
  macrocycle?: Array<{ name?: string; weeks?: number; duration_weeks?: number }> | null;
  macro_weeks?: number | null;
} | null | undefined;

export type CurrentCycle =
  | { kind: 'published'; cycle: PublishedCycle; status: 'vigente' | 'programado' | 'encerrado' }
  | {
      kind: 'derived';
      planName: string | null;
      phase: string | null;
      weekIndex: number | null;
      totalWeeks: number | null;
      label: string;
    }
  | { kind: 'none' };

const isDate = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

const positiveInt = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : null;
};

function totalWeeksOf(active: ActivePeriodization): number | null {
  const declared = positiveInt(active?.macro_weeks);
  if (declared) return declared;
  if (!Array.isArray(active?.macrocycle)) return null;
  const sum = active.macrocycle.reduce(
    (acc, macro) => acc + (positiveInt(macro?.weeks ?? macro?.duration_weeks) ?? 0),
    0,
  );
  return sum >= 1 ? sum : null;
}

export function deriveCurrentCycle(input: {
  publishedCycles: readonly PublishedCycle[] | null | undefined;
  activePeriodization: ActivePeriodization;
  /** Data de negócio yyyy-MM-dd. */
  today: string;
}): CurrentCycle {
  const cycles = (input.publishedCycles ?? []).filter(
    (cycle) => isDate(cycle?.start_date) && isDate(cycle?.end_date),
  );
  const vigente = cycles.find(
    (cycle) => cycle.start_date! <= input.today && input.today <= cycle.end_date!,
  );
  if (vigente) return { kind: 'published', cycle: vigente, status: 'vigente' };
  const programado = cycles
    .filter((cycle) => cycle.start_date! > input.today)
    .sort((a, b) => a.start_date!.localeCompare(b.start_date!))[0];
  if (programado) return { kind: 'published', cycle: programado, status: 'programado' };
  if (cycles.length) {
    const last = [...cycles].sort((a, b) => b.end_date!.localeCompare(a.end_date!))[0];
    return { kind: 'published', cycle: last, status: 'encerrado' };
  }

  const active = input.activePeriodization;
  const phase = typeof active?.current_phase === 'string' && active.current_phase.trim()
    ? active.current_phase.trim()
    : null;
  const weekIndex = positiveInt(active?.current_week_index);
  if (!active || (!phase && !weekIndex)) return { kind: 'none' };

  const total = totalWeeksOf(active);
  const totalWeeks = total && weekIndex && total >= weekIndex ? total : null;
  const planName = typeof active.plan_name === 'string' && active.plan_name.trim()
    ? active.plan_name.trim()
    : null;
  const parts = [
    phase ? `Fase atual: ${phase}` : null,
    weekIndex
      ? totalWeeks
        ? `semana ${weekIndex} de ${totalWeeks} do plano`
        : `semana ${weekIndex} do plano`
      : null,
  ].filter(Boolean);
  return {
    kind: 'derived',
    planName,
    phase,
    weekIndex,
    totalWeeks,
    label: parts.join(' · '),
  };
}
