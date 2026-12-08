import type { StrengthRecord } from "@/lib/recordTimeline";
type TimelineCard = { name: string; start: string; end: string; records: StrengthRecord[]; sessions: number; months: [string, number][]; page?: number; pages?: number };
const fmt = (date: string) => date.slice(0, 10).split("-").reverse().join("/");
export function drawRecordCard(canvas: HTMLCanvasElement, card: TimelineCard, progress = 1) {
  if (canvas.width !== 1080) canvas.width = 1080;
  if (canvas.height !== 1350) canvas.height = 1350;
  const ctx = canvas.getContext("2d"); if (!ctx) throw Error("Não foi possível criar o card.");
  ctx.fillStyle = "#08090b"; ctx.fillRect(0, 0, 1080, 1350); ctx.fillStyle = "#ef7a45"; ctx.fillRect(0, 0, 14, 1350);
  ctx.font = "700 28px system-ui"; ctx.fillText("9FIT / PROGRESSO", 72, 95); ctx.fillStyle = "#ffffff"; ctx.font = "800 64px system-ui"; ctx.fillText("SEUS RECORDES.", 72, 190);
  ctx.font = "500 28px system-ui"; ctx.fillText(card.name.slice(0, 42), 72, 244); ctx.fillStyle = "#b9bbc3"; ctx.font = "24px system-ui"; ctx.fillText(`${fmt(card.start)} — ${fmt(card.end)}`, 72, 292);
  ctx.fillStyle = "#ef7a45"; ctx.font = "700 34px system-ui"; ctx.fillText(`${card.sessions} treinos concluídos no período`, 72, 362);
  const months: [string,number][] = [];
  const firstMonth = new Date(`${card.start.slice(0,7)}-01T12:00:00Z`), lastMonth = new Date(`${card.end.slice(0,7)}-01T12:00:00Z`);
  const monthCount = (lastMonth.getUTCFullYear()-firstMonth.getUTCFullYear())*12+lastMonth.getUTCMonth()-firstMonth.getUTCMonth()+1;
  const bucketSize = Math.max(1,Math.ceil(monthCount/12)), counts = new Map(card.months);
  for(let index=0;index<monthCount;index+=bucketSize){
    let count=0;const label=new Date(Date.UTC(firstMonth.getUTCFullYear(),firstMonth.getUTCMonth()+index,1)).toISOString().slice(0,7);
    for(let offset=index;offset<Math.min(monthCount,index+bucketSize);offset++)count+=counts.get(new Date(Date.UTC(firstMonth.getUTCFullYear(),firstMonth.getUTCMonth()+offset,1)).toISOString().slice(0,7))||0;
    months.push([label,count]);
  }
  const max = Math.max(1, ...months.map(([, value]) => value));
  months.forEach(([month, count], index) => { const width = 850 / Math.max(1, months.length), height = 110 * count / max * progress;
    ctx.fillStyle = "#ef7a45"; ctx.fillRect(76 + index * width, 510 - height, Math.max(8, width - 15), height);
    ctx.fillStyle = "#b9bbc3"; ctx.font = "18px system-ui"; ctx.fillText(`${month.slice(5)}/${month.slice(2, 4)}`, 76 + index * width, 545); });
  const shown = card.records.slice(0, Math.max(1, Math.ceil(card.records.length * progress)));
  shown.forEach((record, index) => {
    const y = 615 + index * 76; ctx.fillStyle = "#ffffff"; ctx.font = "600 27px system-ui";
    let name = record.exercise_name; while (ctx.measureText(name).width > 660 && name.length > 10) name = name.slice(0, -2); if (name !== record.exercise_name) name += "…";
    ctx.fillText(name, 76, y); ctx.fillStyle = "#ef7a45"; ctx.font = "700 28px system-ui"; ctx.fillText(`${record.weight_kg.toLocaleString("pt-BR")} kg`, 790, y);
    ctx.fillStyle = "#b9bbc3"; ctx.font = "20px system-ui"; ctx.fillText(new Date(record.recorded_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }), 76, y + 29);
  });
  if (!card.records.length) { ctx.fillStyle = "#ffffff"; ctx.font = "28px system-ui"; ctx.fillText("Seu ciclo de treinos, registrado.", 76, 635); }
  ctx.fillStyle = "#b9bbc3"; ctx.font = "20px system-ui"; ctx.fillText("Cargas registradas · sem estimativas de 1RM", 76, 1278);
  ctx.fillText(`9FIT${card.pages && card.pages > 1 ? ` · Card ${(card.page || 0) + 1}/${card.pages}` : ""}`, 76, 1314);
}
export async function recordCardFile(card: TimelineCard) {
  const canvas = document.createElement("canvas"); drawRecordCard(canvas, card);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(Error("Falha ao exportar imagem.")), "image/png"));
  return new File([blob], `9fit-recordes-${card.start}-${card.end}-${(card.page || 0) + 1}.png`, { type: "image/png" });
}
export function downloadRecordMedia(file: File) { const url = URL.createObjectURL(file); const anchor = document.createElement("a"); anchor.href = url; anchor.download = file.name; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 30000); }
export function recordVideoType() { return typeof MediaRecorder === "undefined" ? null : ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/mp4"].find(type => MediaRecorder.isTypeSupported(type)) || null; }
export async function recordTimelineVideo(card: TimelineCard, signal: AbortSignal) {
  const mimeType = recordVideoType(); if (!mimeType) throw Error("Este navegador não exporta vídeo. Use o card.");
  const canvas = document.createElement("canvas"); drawRecordCard(canvas, { ...card, records: card.records.slice(0, 8) }, 0);
  if (!canvas.captureStream) throw Error("Este navegador não exporta vídeo. Use o card.");
  const stream = canvas.captureStream(24), recorder = new MediaRecorder(stream, { mimeType }), chunks: BlobPart[] = [];
  const duration = Math.min(15000, Math.max(8000, card.records.length * 500)); const start = performance.now();
  try {
    return await new Promise<File>((resolve, reject) => {
      let frame = 0;
      const cleanup = () => { cancelAnimationFrame(frame); signal.removeEventListener("abort", abort); };
      const abort = () => { cleanup(); if (recorder.state !== "inactive") recorder.stop(); reject(Error("Exportação cancelada.")); };
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => { cleanup(); reject(Error("Não foi possível exportar o vídeo.")); };
      recorder.onstop = () => { cleanup(); if (!signal.aborted) resolve(new File(chunks, `9fit-timeline-${card.start}-${card.end}.${mimeType.includes("mp4") ? "mp4" : "webm"}`, { type: mimeType.split(";")[0] })); };
      signal.addEventListener("abort", abort, { once: true }); if (signal.aborted) { abort(); return; }
      recorder.start();
      const animate = () => { const progress = Math.min(1, (performance.now() - start) / duration), pages = Math.max(1, Math.ceil(card.records.length / 8));
        const page = Math.min(pages - 1, Math.floor(progress * pages)); drawRecordCard(canvas, { ...card, records: card.records.slice(page * 8, page * 8 + 8), page, pages }, Math.min(1, progress * 2));
        if (progress < 1) frame = requestAnimationFrame(animate); else recorder.stop(); };
      frame = requestAnimationFrame(animate);
    });
  } finally { stream.getTracks().forEach(track => track.stop()); }
}
