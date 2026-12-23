/**
 * Identidade exibida e frescor de medição — regra única para Perfil,
 * Início e Progresso.
 *
 * Nome de marca gravado em athletes.name ("NINE", "NINE PRO"...) não é
 * nome de pessoa: cai para o nome do perfil da conta e, por último,
 * para o prefixo do e-mail real da conta.
 */

const BRAND_PLACEHOLDERS = new Set([
  "nine",
  "nine pro",
  "nine fit",
  "9fit",
  "9fit pro",
  "9fitpro",
  "fit os",
  "aluno 9fit",
  "aluno nine",
  "atleta",
]);

export function isBrandPlaceholderName(name: string | null | undefined): boolean {
  if (!name) return true;
  const normalized = name.trim().toLowerCase().replace(/\s+/g, " ");
  return normalized.length === 0 || BRAND_PLACEHOLDERS.has(normalized);
}

export function resolveDisplayName(input: {
  athleteName?: string | null;
  profileName?: string | null;
  email?: string | null;
}): string {
  if (!isBrandPlaceholderName(input.athleteName)) return input.athleteName!.trim();
  if (!isBrandPlaceholderName(input.profileName)) return input.profileName!.trim();
  const prefix = input.email?.split("@")[0]?.trim();
  if (prefix) return prefix;
  return "Atleta";
}

/** Medição com mais de 30 dias não pode ser vendida como "atual" sem data. */
export const STALE_MEASUREMENT_DAYS = 30;

export function measurementAgeDays(
  measuredAt: string | Date | null | undefined,
  now: Date = new Date(),
): number | null {
  if (!measuredAt) return null;
  const at = measuredAt instanceof Date ? measuredAt : new Date(measuredAt);
  if (Number.isNaN(at.getTime())) return null;
  return Math.floor((now.getTime() - at.getTime()) / 86_400_000);
}

export function isStaleMeasurement(
  measuredAt: string | Date | null | undefined,
  now: Date = new Date(),
): boolean {
  const age = measurementAgeDays(measuredAt, now);
  return age !== null && age > STALE_MEASUREMENT_DAYS;
}
