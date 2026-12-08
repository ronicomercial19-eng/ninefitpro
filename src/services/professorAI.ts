import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";
import type { BaseWorkoutRef, BaseWorkoutSource } from "../../supabase/functions/_shared/baseWorkoutContract";
import { confirmTechniqueReferences } from "../../supabase/functions/_shared/trainingTechniqueContract";
export async function professorAI(
  athleteId: string,
  mode: string,
  message?: string,
  history: Array<{ role: string; content: string }> = [],
  skillId?: string,
  annualDraft?: { planId: string; phaseIndex: number; date: string; revision: string },
  baseWorkout?: BaseWorkoutRef,
  techniqueIds?: string[],
) {
  const { data, error } = await supabase.functions.invoke("ai-coach", {
    body: {
      audience: "professional",
      skill_id: skillId,
      annual_draft: annualDraft,
      base_workout: baseWorkout,
      technique_ids: techniqueIds,
      athlete_id: athleteId,
      mode,
      message,
      history,
      data: { athleteId },
    },
  });
  if (error) {
    const details = await error.context?.json?.().catch(() => null);
    throw new Error(
      functionErrorMessage(details, "Não foi possível consultar a IA. Tente novamente."),
    );
  }
  if (data?.success !== true || !data.data)
    throw new Error(functionErrorMessage(data, "Resposta da IA não confirmada."));
  if (mode === "draft_training") confirmTechniqueReferences(techniqueIds || [], data.data.technique_sources);
  return data.data as {
    content: string;
    skills_applied?: {id:string;slug:string;version:number}[];
    recommendations?: any[];
    annual_source?: { planId: string; phaseIndex: number; date: string; revision: string };
    base_source?: BaseWorkoutSource;
    technique_sources?: { id: string; name: string; updated_at: string; source_document: string; source_sha256: string }[];
    draft?: { title: string; exercises: any[] };
  };
}

