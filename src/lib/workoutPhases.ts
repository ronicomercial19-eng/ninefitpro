export type SessionPhase = 'preparation' | 'training' | 'recovery';
export const SESSION_PHASES = [
  { key: 'preparation', title: 'Preparação', description: 'Ativação e movimentos de preparação prescritos.' },
  { key: 'training', title: 'Treino', description: 'Exercícios, séries e doses do seu profissional.' },
  { key: 'recovery', title: 'Pós-treino', description: 'Volta à calma e recuperação prescritas.' },
] as const;
const normalize = (value: unknown) => typeof value === 'string' ? value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[ -]/g, '_') : '';
/** Only explicit prescription metadata determines the phase, never exercise names. */
export function exerciseSessionPhase(value: unknown): SessionPhase {
  if (!value || typeof value !== 'object') return 'training';
  const row = value as Record<string, unknown>;
  const observations = row.observations && typeof row.observations === 'object' ? row.observations as Record<string, unknown> : {};
  // Older base prescriptions explicitly prefix the block in the technical notes.
  const marker = typeof row.notes === 'string' ? row.notes.match(/^\s*(?:\[)?(neural|integra[çc][aã]o|integration|principal|reset)(?:\]|\s*[:—–-])/i)?.[1] : undefined;
  const block = normalize(row.session_phase ?? observations.session_phase ?? row._bloco ?? row.bloco ?? row.block ?? observations.bloco ?? observations.block ?? marker);
  if (['preparation', 'preparacao', 'warmup', 'warm_up', 'neural', 'integracao', 'integration', 'mobilidade', 'liberacao', 'estabilidade'].includes(block)) return 'preparation';
  if (['recovery', 'pos_treino', 'cooldown', 'cool_down', 'reset', 'volta_a_calma'].includes(block)) return 'recovery';
  return 'training';
}
export function phaseExerciseIndexes(exercises: readonly unknown[], phase: SessionPhase): number[] {
  return exercises.flatMap((exercise, index) => exerciseSessionPhase(exercise) === phase ? [index] : []);
}
/** Keep the Today preview and guided player on the same day of a weekly assignment. */
export function sessionExercisesForDay<T extends { training_day?: string }>(exercises: T[], day: string): T[] {
  const matching = exercises.filter(exercise => exercise.training_day === day);
  return matching.length ? matching : exercises;
}
export function phaseProgress(exercises: readonly { sets?: unknown }[], indexes: readonly number[], completed: Record<string, boolean[]>) {
  const total = indexes.reduce((n, index) => n + (Number(exercises[index].sets) || 0), 0);
  const done = indexes.reduce((n, index) => n + Array.from({ length: Number(exercises[index].sets) || 0 }, (_, set) => completed[String(index)]?.[set] === true ? 1 : 0).reduce((a, b) => a + b, 0), 0);
  return { total, done, complete: total > 0 && done === total };
}
