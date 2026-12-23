import { SESSION_PHASES, phaseExerciseIndexes, type SessionPhase } from './workoutPhases';

/**
 * Seleção honesta de fase da sessão (item 4.5).
 * A prescrição pode publicar só 1 das 3 fases (ex.: só Treino). Nesse caso a
 * tela não pode abrir numa fase vazia fingindo sessão completa, nem inventar
 * etapas: abre na primeira fase com etapas reais e nomeia as vazias.
 */
export function populatedSessionPhases(exercises: readonly unknown[]): SessionPhase[] {
  return SESSION_PHASES
    .map((item) => item.key)
    .filter((key) => phaseExerciseIndexes(exercises, key).length > 0);
}

export function emptySessionPhases(exercises: readonly unknown[]): SessionPhase[] {
  const populated = new Set(populatedSessionPhases(exercises));
  return SESSION_PHASES.map((item) => item.key).filter((key) => !populated.has(key));
}

/**
 * Fase de abertura: a preferida só vale se tiver etapas publicadas; senão a
 * primeira fase populada na ordem Preparação → Treino → Pós-treino. Sem
 * nenhuma etapa, mantém a preferida (a tela mostra o vazio honesto).
 */
export function resolveInitialSessionPhase(
  exercises: readonly unknown[],
  preferred: SessionPhase = 'preparation',
): SessionPhase {
  const populated = populatedSessionPhases(exercises);
  if (!populated.length) return preferred;
  return populated.includes(preferred) ? preferred : populated[0];
}

/** Próxima fase populada depois da atual (para o CTA de fase vazia). */
export function nextPopulatedSessionPhase(
  exercises: readonly unknown[],
  current: SessionPhase,
): SessionPhase | null {
  const populated = populatedSessionPhases(exercises);
  const order = SESSION_PHASES.map((item) => item.key);
  const after = populated.find((key) => order.indexOf(key) > order.indexOf(current));
  return after ?? populated.find((key) => key !== current) ?? null;
}

/** Resumo factual, ex.: "1 de 3 fases com etapas publicadas · sem etapas: Preparação e Pós-treino". */
export function sessionPhaseSummary(exercises: readonly unknown[]): string {
  const populated = populatedSessionPhases(exercises);
  const empty = emptySessionPhases(exercises);
  const base = `${populated.length} de ${SESSION_PHASES.length} fases com etapas publicadas`;
  if (!empty.length) return base;
  const titles = empty.map((key) => SESSION_PHASES.find((item) => item.key === key)?.title ?? key);
  return `${base} · sem etapas: ${titles.join(' e ')}`;
}


/** Título factual: só promete as fases que a prescrição publicou (4.5). */
export function sessionPhaseHeading(exercises: readonly unknown[]): string {
  const count = populatedSessionPhases(exercises).length;
  if (count === 3) return 'Sua sessão em três fases';
  if (count === 2) return 'Sua sessão em duas fases publicadas';
  if (count === 1) return 'Sua sessão em uma fase publicada';
  return 'Fases da sessão';
}
