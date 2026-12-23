import { validatePrescriptionExercises } from "../../supabase/functions/_shared/professorContract";

export type PhaseSelection = { planId: string; phaseIndex: number; date: string; revision: string };

export function periodizationPhases(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((phase, index) => {
    if (!phase || typeof phase !== "object" || Array.isArray(phase) || index > 63) return [];
    const label = [phase.name, phase.phase, phase.type].find(value => typeof value === "string" && value.trim());
    return [{ index, label: label || `Fase ${index + 1}`, parameters: phase as Record<string, unknown> }];
  });
}

/** Índice de fase só vale se existir na lista normalizada; qualquer outro valor vira "" (sem fase). */
export function resolvePhaseIndex(phases: ReturnType<typeof periodizationPhases>, raw: unknown): string {
  const value = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  if (!Number.isInteger(value)) return "";
  return phases.some(phase => phase.index === value) ? String(value) : "";
}

export function confirmedPhaseWorkout(result: {
  annual_source?: PhaseSelection;
  draft?: { title: string; exercises: unknown };
}, selection: PhaseSelection) {
  const source = result.annual_source;
  if (!source || source.planId !== selection.planId || source.phaseIndex !== selection.phaseIndex
    || source.date !== selection.date || source.revision !== selection.revision) {
    throw new Error("A geração não confirmou a fase selecionada. Nenhum treino foi publicado.");
  }
  if (!result.draft || typeof result.draft.title !== "string" || !result.draft.title.trim()
    || result.draft.title.trim().length > 120) throw new Error("O treino gerado está incompleto. Tente novamente.");
  return { title: result.draft.title.trim(), exercises: validatePrescriptionExercises(result.draft.exercises) };
}
