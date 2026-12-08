export type ReservedClass = { id: string; scheduled_at: string; duration: number | null; title: string | null; status: string };
export function reservedClassEvent(appointment: ReservedClass) {
  if (!["scheduled", "confirmed"].includes(appointment.status)) throw new Error("Esta aula não possui uma reserva ativa.");
  const start = new Date(appointment.scheduled_at);
  const minutes = appointment.duration ?? 60;
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(minutes) || minutes <= 0 || minutes > 1440) throw new Error("Confira a data e a duração da aula.");
  return { id: appointment.id, summary: appointment.title?.trim() || "Aula reservada · 9FIT",
    description: "Reserva registrada no 9FIT. Confira alterações e cancelamentos no aplicativo.",
    startDateTime: start.toISOString(), endDateTime: new Date(start.getTime() + minutes * 60000).toISOString() };
}
const escapeText = (value: string) => value.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
const utc = (value: string) => new Date(value).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
export function foldCalendarLine(value: string) {
  const encoder = new TextEncoder(); let line = "", size = 0; const lines: string[] = [];
  for (const char of value) { const bytes = encoder.encode(char).length; if (size + bytes > 75) { lines.push(line); line = " "; size = 1; } line += char; size += bytes; }
  lines.push(line); return lines.join("\r\n");
}
export function classCalendarFile(appointment: ReservedClass, now = new Date()) {
  const event = reservedClassEvent(appointment);
  if (!/^[a-z0-9-]{1,100}$/i.test(event.id)) throw new Error("Reserva inválida.");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//9FIT//Aulas//PT-BR", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    `UID:${event.id}@ninefitpro.lovable.app`, `DTSTAMP:${utc(now.toISOString())}`, `DTSTART:${utc(event.startDateTime)}`, `DTEND:${utc(event.endDateTime)}`,
    `SUMMARY:${escapeText(event.summary)}`, `DESCRIPTION:${escapeText(event.description)}`, "STATUS:CONFIRMED", "END:VEVENT", "END:VCALENDAR"].map(foldCalendarLine).join("\r\n") + "\r\n";
}
