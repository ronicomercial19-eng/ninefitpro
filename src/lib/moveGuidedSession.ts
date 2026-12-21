import { segmentAt, type RunPlan } from './runGuidance';

export type GuidedHistoryRow = { distance_m: number | string; duration_seconds: number | string; recorded_at: string };
export type RunSplit = { km: number; paceSecPerKm: number; inTarget: boolean };

/** Accept mm:ss or hh:mm:ss, never silently reinterpret an invalid time. */
export function parseRunGoal(value: string): number | null {
  if (!/^\d{1,3}:\d{2}(:\d{2})?$/.test(value.trim())) return null;
  const parts = value.trim().split(':').map(Number);
  if (parts.slice(1).some(part => part > 59)) return null;
  const seconds = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
  return seconds > 0 ? seconds : null;
}

export function guidedHistoryMetrics(rows: GuidedHistoryRow[], now: number) {
  const valid = rows.filter(row => Number.isFinite(Number(row.distance_m)) && Number(row.distance_m) > 0
    && Number.isFinite(Number(row.duration_seconds)) && Number(row.duration_seconds) > 0
    && Number.isFinite(Date.parse(row.recorded_at)) && Date.parse(row.recorded_at) <= now);
  const paces = valid.filter(row => Date.parse(row.recorded_at) >= now - 30 * 86400000)
    .map(row => Number(row.duration_seconds) / (Number(row.distance_m) / 1000))
    // Only suggest running targets from 4–25 km/h. Keep slower sessions in weekly volume.
    .filter(pace => pace >= 3600 / 25 && pace <= 3600 / 4)
    .sort((a, b) => a - b);
  const middle = Math.floor(paces.length / 2);
  const comfortablePaceSecPerKm = paces.length ? (paces.length % 2 ? paces[middle] : (paces[middle - 1] + paces[middle]) / 2) : null;
  const weeklyKm = valid.filter(row => Date.parse(row.recorded_at) >= now - 28 * 86400000)
    .reduce((sum, row) => sum + Number(row.distance_m) / 1000, 0) / 4;
  return { comfortablePaceSecPerKm, weeklyKm };
}

/** Interpolate each crossed kilometre against the previous valid cumulative GPS sample. */
export function crossedRunSplits(plan: RunPlan, previous: { distanceKm: number; elapsedSec: number },
  current: { distanceKm: number; elapsedSec: number }, completed: RunSplit[], lastBoundarySec: number) {
  const added: RunSplit[] = [];
  let boundarySec = lastBoundarySec;
  if (current.distanceKm <= previous.distanceKm || current.elapsedSec < previous.elapsedSec) return { added, boundarySec };
  for (let km = completed.length + 1; km <= Math.floor(current.distanceKm); km++) {
    const fraction = (km - previous.distanceKm) / (current.distanceKm - previous.distanceKm);
    const atSec = previous.elapsedSec + fraction * (current.elapsedSec - previous.elapsedSec);
    const paceSecPerKm = atSec - boundarySec;
    const target = segmentAt(plan, km - 0.5).paceSecPerKm;
    added.push({ km, paceSecPerKm, inTarget: target !== null && Math.abs(paceSecPerKm - target) <= plan.toleranceSecPerKm });
    boundarySec = atSec;
  }
  return { added, boundarySec };
}