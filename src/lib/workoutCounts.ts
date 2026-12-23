/**
 * Fonte única de leitura dos treinos concluídos e do relógio do plano.
 *
 * Causa raiz (varredura 22/12, itens 1.4/1.6/1.9): a mesma conta mostrava
 * 0, 7 e 1 porque cada tela contava uma janela diferente sem dizer qual —
 * ficha PDI conta 30 dias, card/roadmap contam o histórico inteiro e o
 * Planejamento contava presença sem o filtro completion_valid. E três
 * prazos diferentes pareciam o mesmo relógio: início da prescrição,
 * semana da periodização e horizonte declarado da meta.
 *
 * Regra: toda contagem carrega a janela no rótulo; o marco de conquista é
 * um só (10 treinos no histórico); só a semana da periodização é o relógio
 * do plano — prescrição e horizonte declarado são outros objetos, nomeados.
 */

/** Marco do roadmap: primeiros 10 treinos concluídos no histórico. */
export const WORKOUT_MILESTONE_TARGET = 10;

export const WORKOUT_COUNT_LABELS = {
  history: 'treinos concluídos no histórico',
  last30d: 'treinos concluídos em 30 dias',
  week: 'treinos concluídos nesta semana',
} as const;

export type WorkoutMilestone = {
  target: number;
  /** Total histórico, sem teto. */
  total: number;
  /** Progresso exibido, com teto no marco. */
  current: number;
  reached: boolean;
  /** Rótulo honesto: progresso rumo ao marco, ou marco atingido. */
  label: string;
};

export function workoutMilestone(total: number | null | undefined): WorkoutMilestone | null {
  if (total == null || !Number.isFinite(total) || total < 0) return null;
  const target = WORKOUT_MILESTONE_TARGET;
  const reached = total >= target;
  return {
    target,
    total,
    current: Math.min(total, target),
    reached,
    label: reached
      ? `Primeiros ${target} treinos · marco atingido (${total} no histórico)`
      : `Primeiros ${target} treinos · ${total}/${target} no histórico`,
  };
}

/**
 * Estado do relógio do plano a partir da semana da periodização.
 * A view vw_athlete_periodizacao_ativa clampa current_week_index no total,
 * então semana == total pode ser a última semana OU um plano já encerrado
 * sendo exibido como vigente. Não dá para distinguir sem a data de início
 * do plano (a view não expõe snap_started) — o rótulo diz isso em vez de
 * fingir vigência.
 */
export type PlanClockState = 'active' | 'last-or-finished' | 'unknown';

export function planClockState(currentWeek: number | null | undefined, totalWeeks: number | null | undefined): PlanClockState {
  if (currentWeek == null || totalWeeks == null || !Number.isFinite(currentWeek) || !Number.isFinite(totalWeeks) || totalWeeks <= 0) return 'unknown';
  return currentWeek >= totalWeeks ? 'last-or-finished' : 'active';
}

export const PLAN_CLOCK_LABEL = 'Relógio do plano: semana da periodização';
export const PLAN_LAST_OR_FINISHED_LABEL =
  'Você está na última semana do plano — ou ele já encerrou e aguarda renovação. Confirme o próximo ciclo com seu professor.';
