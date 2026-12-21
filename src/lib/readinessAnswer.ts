export function answerSuffix(value: unknown): string {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5
    ? ` (${value}/5)`
    : "";
}
