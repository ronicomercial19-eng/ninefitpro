export type MovePoint = { lat: number; lng: number };
export type MoveSample = { timestamp: number; distanceMeters: number };

export function moveElapsedSeconds(now: number, startedAt: number, pausedMs: number, pauseStartedAt: number | null) {
  return Math.max(0, Math.floor(((pauseStartedAt ?? now) - startedAt - pausedMs) / 1000));
}

export function moveDistanceMeters(from: MovePoint, to: MovePoint) {
  const radians = Math.PI / 180;
  const a = Math.sin((to.lat - from.lat) * radians / 2) ** 2
    + Math.cos(from.lat * radians) * Math.cos(to.lat * radians)
    * Math.sin((to.lng - from.lng) * radians / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

export function moveCoordinateDelta(from: MovePoint, to: MovePoint, previousTimestamp: number, timestamp: number, accuracy: number) {
  const delta = moveDistanceMeters(from, to);
  const elapsed = (timestamp - previousTimestamp) / 1000;
  if (!Number.isFinite(delta) || elapsed <= 0 || delta / elapsed > 8) return null;
  return delta >= Math.max(3, 0.5 * accuracy) ? delta : 0;
}

// Cumulative distances allow interpolation at the ten-second window boundary.
export function moveWindowSpeed(samples: MoveSample[], timestamp: number) {
  const cutoff = timestamp - 10000;
  while (samples.length > 2 && samples[1].timestamp <= cutoff) samples.shift();
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (!first || !last || last.timestamp <= first.timestamp) return 0;
  let startTime = first.timestamp;
  let startDistance = first.distanceMeters;
  const second = samples[1];
  if (first.timestamp < cutoff && second && second.timestamp > first.timestamp) {
    const fraction = (cutoff - first.timestamp) / (second.timestamp - first.timestamp);
    startTime = cutoff;
    startDistance += (second.distanceMeters - first.distanceMeters) * fraction;
  }
  return Math.round(Math.max(0, (last.distanceMeters - startDistance) / ((last.timestamp - startTime) / 1000)) * 36) / 10;
}

// Doppler speed from the GPS chip is steadier than speed derived from jittery positions.
// Returns km/h, or null when the reading is missing, implausible for running or too inaccurate.
export function moveDopplerSpeedKmh(speedMps: number | null | undefined, accuracy: number | null | undefined) {
  if (speedMps == null || !Number.isFinite(speedMps) || speedMps < 0 || speedMps > 12) return null;
  if (accuracy != null && (!Number.isFinite(accuracy) || accuracy > 25)) return null;
  return speedMps * 3.6;
}

// Exponential smoothing so the displayed speed and pace do not jump between fixes.
export function moveSmoothSpeed(previousKmh: number, nextKmh: number, alpha = 0.35) {
  if (!Number.isFinite(nextKmh) || nextKmh < 0) return Number.isFinite(previousKmh) ? previousKmh : 0;
  if (!Number.isFinite(previousKmh) || previousKmh <= 0) return Math.round(nextKmh * 10) / 10;
  return Math.round((previousKmh + alpha * (nextKmh - previousKmh)) * 10) / 10;
}

export function movePace(speedKmh: number, minimumSpeedKmh = 1) {
  if (!Number.isFinite(speedKmh) || speedKmh <= 0 || speedKmh < minimumSpeedKmh) return '—';
  const totalSeconds = Math.round(3600 / speedKmh);
  return `${Math.floor(totalSeconds / 60)}'${String(totalSeconds % 60).padStart(2, '0')}"`;
}

export function isSuspectMove(distanceKm: number, seconds: number) {
  return seconds < 30 || distanceKm < 0.05 || distanceKm / (seconds / 3600) > 25;
}
