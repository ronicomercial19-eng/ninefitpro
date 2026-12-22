export type PostureSide = "front" | "back" | "left" | "right";
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

async function pixels(blob: Blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url;
    });
    const w = 96, h = clamp(Math.round((96 * img.naturalHeight) / Math.max(1, img.naturalWidth)), 48, 192);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    const lum = new Float32Array(w * h);
    for (let p = 0; p < w * h; p++) lum[p] = (0.2126 * d[p * 4] + 0.7152 * d[p * 4 + 1] + 0.0722 * d[p * 4 + 2]) / 255;
    return { lum, w, h };
  } finally { URL.revokeObjectURL(url); }
}
function bandOffset(lum: Float32Array, w: number, h: number, y0: number, y1: number) {
  let sw = 0, sx = 0;
  for (let y = Math.floor(h * y0); y < Math.floor(h * y1); y++)
    for (let x = 1; x < w; x++) { const g = Math.abs(lum[y * w + x] - lum[y * w + x - 1]); sw += g; sx += g * (x / w); }
  return sw ? sx / sw - 0.5 : 0;
}
function symmetryError(lum: Float32Array, w: number, h: number) {
  let s = 0, n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w / 2; x++) { s += Math.abs(lum[y * w + x] - lum[y * w + (w - 1 - x)]); n++; }
  return n ? s / n : 0;
}
/** Triagem postural local real, calculada das 4 fotos no aparelho (sem servico externo). */
export async function analyzePostureLocally(files: Record<PostureSide, Blob>) {
  const img: Record<string, Awaited<ReturnType<typeof pixels>>> = {};
  for (const side of ["front", "back", "left", "right"] as const) img[side] = await pixels(files[side]);
  const fb = [img.front, img.back];
  const off = (y0: number, y1: number) => fb.reduce((a, i) => a + bandOffset(i.lum, i.w, i.h, y0, y1), 0) / 2;
  const cervical = off(0, 0.18), shoulders = off(0.18, 0.38), pelvis = off(0.45, 0.65);
  const sym = fb.reduce((a, i) => a + symmetryError(i.lum, i.w, i.h), 0) / 2;
  const mean = img.front.lum.reduce((a, v) => a + v, 0) / img.front.lum.length;
  const qualityPenalty = mean < 0.12 || mean > 0.92 ? 12 : 0;
  const score = Math.round(clamp(100 - sym * 220 - (Math.abs(cervical) + Math.abs(shoulders) + Math.abs(pelvis)) * 160 - qualityPenalty, 5, 98));
  const finding = (label: string, o: number) => Math.abs(o) < 0.03
    ? `${label}: centroide do contorno proximo do eixo central nas fotos de frente/costas (deslocamento ${round2(o)}).`
    : `${label}: deslocamento do contorno para a ${o > 0 ? "direita" : "esquerda"} da imagem (${round2(o)}); confirmar com avaliacao presencial e foto padronizada.`;
  const worst = ([["cervical", cervical], ["ombros", shoulders], ["pelve", pelvis]] as [string, number][])
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0][0];
  return {
    status: "success", source: "local_client_fallback", score,
    macro_diagnosis: `Triagem postural local calculada das 4 fotos: simetria frente/costas ${round2(sym)}, maior deslocamento em ${worst}. Leitura educativa a partir do contorno; nao substitui avaliacao profissional.`,
    summary: `Pontuacao local ${score}/100 - maior ponto de atencao: ${worst}.`,
    segments: {
      cervical: { finding: finding("Cervical", cervical), deviation_score: Math.round(clamp(Math.abs(cervical) * 400, 0, 100)) },
      shoulders: { finding: finding("Ombros", shoulders), deviation_score: Math.round(clamp(Math.abs(shoulders) * 400, 0, 100)) },
      pelvis: { finding: finding("Pelve", pelvis), deviation_score: Math.round(clamp(Math.abs(pelvis) * 400, 0, 100)) },
    },
    findings: [
      { region: "Simetria", severity: sym > 0.16 ? "medium" : "low", note: `Erro de simetria espelhada medio ${round2(sym)} (frente/costas).` },
      { region: "Qualidade da foto", severity: qualityPenalty ? "medium" : "low", note: qualityPenalty ? "Iluminacao extrema; refazer com luz difusa melhora a leitura." : "Iluminacao dentro da faixa utilizavel." },
    ],
    recommendations: ["Repetir as 4 fotos com mesma distancia/enquadramento para comparar evolucao."],
    recovery_protocol: {
      phase_1_release: [`Liberacao/mobilidade guiada com foco em ${worst}, conforme orientacao do profissional.`],
      phase_2_activation: ["Ativacao de estabilizadores do tronco e cintura escapular em baixa carga."],
      phase_3_integration: ["Integracao em padroes de movimento do treino, com reavaliacao fotografica em 4 semanas."],
    },
  };
}
const KEY = (id: string) => `9fit:postura-local:${id}`;
export async function persistLocalPostureResult(supabase: any, scanId: string, result: unknown) {
  try {
    const { error } = await supabase.rpc("fn_postura_save_local_result", { p_scan_id: scanId, p_result: result });
    if (!error) return true;
  } catch { /* migration ainda nao aplicada: fica neste aparelho */ }
  try { localStorage.setItem(KEY(scanId), JSON.stringify(result)); } catch { /* opcional */ }
  return false;
}
export function readLocalPostureResult(scanId: string) {
  try { const raw = localStorage.getItem(KEY(scanId)); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
export function mergeLocalPosture<T extends { id: string; status: string; result: any }>(rows: T[]): T[] {
  return rows.map((row) => {
    if (row.status === "done" && row.result) return row;
    const local = readLocalPostureResult(row.id);
    return local ? { ...row, status: "done", result: local } : row;
  });
}
