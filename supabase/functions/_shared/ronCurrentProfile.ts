const weightFields = new Set(["weight", "weight_kg", "peso", "peso_kg", "peso_atual"]);
/** Onboarding declarations are historical; current weight comes only from the canonical snapshot. */
export function ronCurrentProfile(profile: Record<string, unknown> | null | undefined, snapshot: { weight?: unknown } | null): Record<string, unknown> & { current_weight: unknown } {
  const result = { ...(profile ?? {}) };
  const declared = result.declared;
  if (declared && typeof declared === "object" && !Array.isArray(declared)) {
    result.declared = Object.fromEntries(Object.entries(declared).filter(([key]) => !weightFields.has(key)));
  }
  return { ...result, current_weight: snapshot?.weight ?? { value: null, status: "unavailable" } };
}
