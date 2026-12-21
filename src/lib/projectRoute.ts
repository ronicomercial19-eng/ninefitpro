import type { MovePoint } from './moveMetrics';

/** Projeta o trajeto num retângulo, mantendo a proporção. Retorna null se não houve deslocamento. */
export function projectRoute(input: MovePoint[], width: number, height: number) {
  const path = input.filter(p => Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180);
  if (path.length < 2) return null;
  const step = Math.max(1, Math.floor(path.length / 240));
  const pts = path.filter((_, i) => i % step === 0 || i === path.length - 1);
  const lat0 = pts.reduce((sum, p) => sum + p.lat, 0) / pts.length;
  const kx = Math.cos((lat0 * Math.PI) / 180);
  const xs = pts.map((p) => p.lng * kx);
  const ys = pts.map((p) => -p.lat);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const spanX = maxX - minX, spanY = maxY - minY;
  if (spanX < 1e-6 && spanY < 1e-6) return null;
  const scale = Math.min(width / Math.max(spanX, 1e-9), height / Math.max(spanY, 1e-9));
  const offX = (width - spanX * scale) / 2;
  const offY = (height - spanY * scale) / 2;
  return xs.map((x, i) => ({ x: offX + (x - minX) * scale, y: offY + (ys[i] - minY) * scale }));
}
