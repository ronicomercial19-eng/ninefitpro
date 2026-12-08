export type TrainingTechnique = {
  id: string; name: string; category: string; description: string;
  source_reference: Record<string, unknown>; examples: unknown[];
  source_document: string; source_sha256: string; updated_at: string;
};

export function selectedTechniqueIds(value: unknown): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 10
    || value.some(id => typeof id !== "string" || !/^[a-z0-9-]{1,80}$/.test(id))
    || new Set(value).size !== value.length) throw new Error("Seleção de técnicas inválida.");
  return value;
}

export function confirmTechniqueReferences(ids: string[], sources: { id: string }[] | undefined) {
  if (ids.length && (!Array.isArray(sources) || ids.some(id => !sources.some(source => source?.id === id)))) {
    throw new Error("A geração não confirmou as técnicas selecionadas. Atualize a integração antes de atribuir.");
  }
}
