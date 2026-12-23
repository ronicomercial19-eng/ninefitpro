import type { StrengthRecord } from "@/lib/recordTimeline";
type TimelineCard = { name: string; start: string; end: string; records: StrengthRecord[]; sessions: number; months: [string, number][]; page?: number; pages?: number };
const fmt = (date: string) => date.slice(0, 10).split("-").reverse().join("/");
export function drawRecordCard(canvas: HTMLCanvasElement, card: TimelineCard, progress = 1) {
  if (canvas.width !== 1080) canvas.width = 1080;
  if (canvas.height !== 1350) canvas.height = 1350;
  const ctx = canvas.getContext("2d"); if (!ctx) throw Error("Não foi possível criar o card.");
  // Edição Cards 1: papel gelo, jornal premium, 9 vazado, barra laranja.
  const INK = "#090909", LARANJA = "#E8571A", CHAMPANHE = "#C9A86A", MUTED = "rgba(9,9,9,0.55)", HAIRLINE = "rgba(9,9,9,0.15)";
  ctx.fillStyle = "#EFE9DC"; ctx.fillRect(0, 0, 1080, 1350);
  const X = 84, W = 1080 - X * 2;
  // 9 vazado no fundo
  ctx.textBaseline = "alphabetic"; ctx.textAlign = "right";
  ctx.strokeStyle = "rgba(9,9,9,0.14)"; ctx.lineWidth = 2;
  ctx.font = "italic 400 760px Georgia, 'Times New Roman', serif";
  ctx.strokeText("9", 1120, 620);
  ctx.textAlign = "left";
  // Eyebrow NINE / RECORDES + EDIÇÃO 01
  ctx.fillStyle = LARANJA; ctx.font = "700 28px system-ui";
  ctx.fillText("N I N E  /  R E C O R D E S", X, 118);
  ctx.fillStyle = CHAMPANHE; ctx.textAlign = "right";
  ctx.fillText("E D I Ç Ã O  0 1", X + W, 118); ctx.textAlign = "left";
  // Título serifado itálico
  ctx.fillStyle = INK; ctx.font = "italic 400 72px Georgia, 'Times New Roman', serif";
  ctx.fillText("A prova, em números.", X, 216);
  ctx.fillStyle = MUTED; ctx.font = "26px system-ui";
  ctx.fillText(`${fmt(card.start)} — ${fmt(card.end)}`, X, 264);
  const hero = card.records.length ? [...card.records].sort((a, b) => b.weight_kg - a.weight_kg)[0] : null;
  // Estado: 1 palavra
  ctx.fillStyle = LARANJA; ctx.font = "700 30px system-ui";
  ctx.fillText(hero ? "R E C O R D E" : "J O R N A D A", X, 360);
  // Número-herói: maior recorde, serifada itálica gigante gelo no palco
  const heroText = hero ? `${hero.weight_kg.toLocaleString("pt-BR")} kg` : `${card.sessions}`;
  let size = 330;
  ctx.font = `italic 400 ${size}px Georgia, 'Times New Roman', serif`;
  while (ctx.measureText(heroText).width > W && size > 90) { size -= 10; ctx.font = `italic 400 ${size}px Georgia, 'Times New Roman', serif`; }
  ctx.globalAlpha = Math.max(0.15, Math.min(1, progress));
  ctx.fillStyle = INK; ctx.fillText(heroText, X - 6, 360 + size * 0.92);
  ctx.globalAlpha = 1;
  const heroBottom = 360 + size * 0.92;
  ctx.fillStyle = INK; ctx.font = "italic 400 54px Georgia, 'Times New Roman', serif";
  let heroName = hero ? hero.exercise_name : "treinos concluídos";
  while (ctx.measureText(heroName).width > W && heroName.length > 10) heroName = heroName.slice(0, -2);
  ctx.fillText(heroName, X, heroBottom + 84);
  // Barra laranja (cheia no exportado; enchendo é do card em tela)
  ctx.fillStyle = "rgba(9,9,9,0.12)"; ctx.fillRect(X, heroBottom + 112, W, 6);
  ctx.fillStyle = LARANJA; ctx.fillRect(X, heroBottom + 112, W * Math.max(0, Math.min(1, progress)), 6);
  // Delta/prova em champanhe: máx. 2 números secundários
  ctx.fillStyle = CHAMPANHE; ctx.font = "500 34px system-ui";
  ctx.fillText(hero ? `HISTÓRICO  ${card.sessions} treinos · ${card.records.length} recordes` : `${card.records.length} recordes registrados`, X, heroBottom + 172);
  // Lista hairline: demais recordes, sem caixa, sem gráfico de dashboard
  const rest = card.records.filter((r) => r !== hero).slice(0, 4);
  const shown = rest.slice(0, Math.max(0, Math.ceil(rest.length * progress)));
  shown.forEach((record, index) => {
    const y = heroBottom + 264 + index * 92;
    ctx.fillStyle = HAIRLINE; ctx.fillRect(X, y - 44, W, 1);
    ctx.fillStyle = INK; ctx.font = "400 34px system-ui";
    let name = record.exercise_name;
    while (ctx.measureText(name).width > W - 240 && name.length > 10) name = name.slice(0, -2);
    if (name !== record.exercise_name) name += "…";
    ctx.fillText(name, X, y);
    ctx.fillStyle = CHAMPANHE; ctx.textAlign = "right";
    ctx.fillText(`${record.weight_kg.toLocaleString("pt-BR")} kg`, X + W, y); ctx.textAlign = "left";
  });
  // Rodapé da edição: Segue. + Rony Napoleão; nome/página sussurram acima
  ctx.fillStyle = HAIRLINE; ctx.fillRect(X, 1196, W, 1);
  ctx.fillStyle = MUTED; ctx.font = "26px system-ui";
  ctx.fillText(card.name.slice(0, 42), X, 1168);
  if (card.pages && card.pages > 1) { ctx.textAlign = "right"; ctx.fillText(`${(card.page || 0) + 1}/${card.pages}`, X + W, 1168); ctx.textAlign = "left"; }
  ctx.fillStyle = INK; ctx.font = "italic 400 44px Georgia, 'Times New Roman', serif";
  ctx.fillText("Segue.", X, 1264);
  ctx.fillStyle = MUTED; ctx.textAlign = "right";
  ctx.fillText("Rony Napoleão", X + W, 1264); ctx.textAlign = "left";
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
