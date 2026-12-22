export function accessExpiry(value?: string | null, now = Date.now()) {
  if (!value) return null;
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return null;
  const daysLeft = Math.max(0, Math.ceil((time - now) / 86_400_000));
  const label = new Date(time).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return { daysLeft, label, showNotice: daysLeft <= 5 };
}
