export type NutritionRead = "loading" | "unread" | "ready" | "stale";

/** Âncora da seção do plano na Dieta nativa. Foods/Início não têm essa seção. */
export const DIET_PLAN_ANCHOR_ID = "plano-alimentar";
export const DIET_PLAN_ROUTE = `/9fit/dieta#${DIET_PLAN_ANCHOR_ID}`;

export type DietPlanAction =
  | { kind: "scroll"; anchorId: string }
  | { kind: "navigate"; to: string };

/**
 * "Ver meu plano" nunca é botão morto: com a seção na página (Dieta), rola
 * até ela; sem a seção (Foods, diálogo do Início), navega para a Dieta já
 * apontando para a seção do plano.
 */
export function dietPlanAction(hasAnchorInPage: boolean): DietPlanAction {
  return hasAnchorInPage
    ? { kind: "scroll", anchorId: DIET_PLAN_ANCHOR_ID }
    : { kind: "navigate", to: DIET_PLAN_ROUTE };
}

/** Leitura já confirmada (updatedAt) não volta a parecer dia vazio se o refresh falhar. */
export function nutritionRead(loading: boolean, error: boolean, confirmed: boolean): NutritionRead {
  if (confirmed) return error ? "stale" : "ready";
  if (loading) return "loading";
  if (error) return "unread";
  return "ready";
}

/** Nome do plano como foi atribuído, só com a inicial maiúscula ("marcela" → "Marcela").
 *  Não reescreve o resto: sigla e nome próprio do profissional ficam como estão. */
export function dietPlanName(dietName: string | null | undefined): string | null {
  const name = dietName?.trim();
  if (!name) return null;
  return name.charAt(0).toLocaleUpperCase("pt-BR") + name.slice(1);
}

/** Fonte do plano exibido: atribuição do profissional, nunca meta gerada pelo app. */
export function dietPlanSourceLine(dietName: string | null | undefined): string {
  return dietPlanName(dietName)
    ? "Plano atribuído pelo seu profissional"
    : "Nenhum plano atribuído pelo profissional";
}

/** Meta ausente não vira número inventado: estado honesto com próximo passo. */
export const MISSING_GOAL_LINE = "Meta não prescrita — falar com profissional";

export function nutritionHeadline(read: NutritionRead, dietName: string | null | undefined): string {
  if (read === "loading") return "Lendo a alimentação de hoje";
  if (read === "unread") return "Alimentação de hoje não confirmada";
  const name = dietPlanName(dietName);
  if (read === "stale") return name ? `${name} · atualização não confirmada` : "Última leitura · atualização não confirmada";
  return name || "Sem plano alimentar ativo";
}

export function nutritionGoalLine(read: NutritionRead, calories: number | null | undefined): string {
  if (read === "loading") return "Lendo a meta";
  if (read === "unread") return "Meta não confirmada";
  return calories ? `de ${calories} kcal` : MISSING_GOAL_LINE.toLocaleLowerCase("pt-BR");
}

export function nutritionKcalText(read: NutritionRead, kcal: number): string {
  if (read === "loading" || read === "unread") return "—";
  return `${Math.round(kcal)} kcal`;
}

export function nutritionReviewFacts(
  read: NutritionRead,
  facts: { dietName: string | null | undefined; meals: number; calories: number; protein: number; waterMl: number; goals: unknown },
): string {
  if (read !== "ready" && read !== "stale") {
    return "A leitura de hoje ainda não foi confirmada. Não invente plano, refeições, calorias nem metas.";
  }
  const diet = dietPlanName(facts.dietName) || "nenhum plano ativo confirmado";
  const stale = read === "stale" ? " A última atualização não foi confirmada; use só estes números já lidos." : "";
  return `Plano: ${diet}. Hoje registrei ${facts.meals} refeições, ${facts.calories} kcal, ${facts.protein} g proteína e ${facts.waterMl} ml água. Metas prescritas: ${JSON.stringify(facts.goals)}.${stale}`;
}
