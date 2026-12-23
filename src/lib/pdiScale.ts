/**
 * Escalas declaradas do PDI (ficha dinâmica) — item 1.8.
 *
 * Valor cru ("tolerância 2", "estresse 9") não diz unidade, faixa nem fonte.
 * Aqui cada escala numérica do PDI ganha: valor com unidade/faixa, as âncoras
 * exatas da pergunta do PDIWizard e a fonte (autorrelatado + data da ficha
 * confirmada, quando existe). Sem interpretação/diagnóstico: só o que o aluno
 * declarou, na escala em que declarou.
 *
 * Faixas/âncoras espelham src/components/9fit/PDIWizard.tsx (slider min=1).
 */

interface PdiScale {
  min: number;
  max: number;
  /** Unidade exibida junto do valor; null = fração da faixa ("9/10"). */
  unit: string | null;
  /** Âncoras da pergunta original, sem juízo sobre o valor. */
  anchors: string;
}

export const PDI_SCALES: Record<string, PdiScale> = {
  volume_tolerance: { min: 1, max: 10, unit: null, anchors: "1 = baixa, 10 = altíssima" },
  stress_sensitivity: { min: 1, max: 10, unit: null, anchors: "1 = nada me abala, 10 = muito sensível" },
  time_horizon: { min: 1, max: 52, unit: "semanas", anchors: "horizonte declarado para a meta" },
};

export function isPdiScaleKey(key: string): boolean {
  return key in PDI_SCALES;
}

function declaredDateLabel(declaredAt: string | null | undefined): string {
  if (!declaredAt) return "autorrelatado, sem data registrada";
  const date = new Date(declaredAt);
  if (Number.isNaN(date.getTime())) return "autorrelatado, sem data registrada";
  const formatted = date.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return `autorrelatado em ${formatted}`;
}

/**
 * Formata uma escala do PDI, ou null se a chave não é escala numérica do PDI
 * (quem chama mantém a exibição atual para os demais campos).
 *
 * Ex.: formatPdiScale("stress_sensitivity", 9, "2026-12-23T15:00:00Z")
 *   → "9/10 (escala de 1 a 10; 1 = nada me abala, 10 = muito sensível) · autorrelatado em 23/12/2026"
 */
export function formatPdiScale(
  key: string,
  value: unknown,
  declaredAt?: string | null,
): string | null {
  const scale = PDI_SCALES[key];
  if (!scale) return null;
  const numeric = typeof value === "number" ? value : Number(value);
  if (value === null || value === undefined || value === "" || !Number.isFinite(numeric)) return null;

  const shown = Number.isInteger(numeric) ? String(numeric) : numeric.toLocaleString("pt-BR");
  const headline = scale.unit ? `${shown} ${scale.unit}` : `${shown}/${scale.max}`;
  const range = scale.unit
    ? `faixa de ${scale.min} a ${scale.max} ${scale.unit}`
    : `escala de ${scale.min} a ${scale.max}`;
  const outOfRange = numeric < scale.min || numeric > scale.max
    ? `; valor fora da faixa de ${scale.min} a ${scale.max} da pergunta`
    : "";
  return `${headline} (${range}; ${scale.anchors}${outOfRange}) · ${declaredDateLabel(declaredAt)}`;
}
