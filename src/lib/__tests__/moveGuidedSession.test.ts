import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRunGoal, guidedHistoryMetrics, crossedRunSplits } from '../moveGuidedSession';
import { buildRunPlan, runReadiness, RunGuide } from '../runGuidance';

test('tempo alvo aceita 55:00 e hh:mm:ss, rejeita valores inválidos', () => {
  assert.equal(parseRunGoal('55:00'), 3300);
  assert.equal(parseRunGoal('01:30:00'), 5400);
  for (const value of ['00:00', '1:60', 'abc', '01:60:00', '']) assert.equal(parseRunGoal(value), null);
});
test('histórico calcula mediana real de 30 dias e volume dividido por quatro semanas', () => {
  const now = Date.parse('2026-12-18T12:00:00Z');
  const rows = [
    { distance_m: 10000, duration_seconds: 3000, recorded_at: '2026-12-17T12:00:00Z' },
    { distance_m: '10000', duration_seconds: '3600', recorded_at: '2026-12-01T12:00:00Z' },
    { distance_m: 10000, duration_seconds: 6000, recorded_at: '2026-11-19T12:00:00Z' },
    { distance_m: 10000, duration_seconds: 100, recorded_at: '2026-11-01T12:00:00Z' },
    { distance_m: 0, duration_seconds: 100, recorded_at: '2026-12-17T12:00:00Z' },
  ];
  assert.deepEqual(guidedHistoryMetrics(rows, now), { comfortablePaceSecPerKm: 360, weeklyKm: 5 });
  assert.deepEqual(guidedHistoryMetrics([], now), { comfortablePaceSecPerKm: null, weeklyKm: 0 });
});
test('sem histórico requer tempo e prontidão bloqueia 21/42, nunca 10', () => {
  assert.equal(buildRunPlan({ distanceKm: 10 }), null);
  assert.ok(buildRunPlan({ distanceKm: 10, goalSeconds: 3300 }));
  assert.equal(runReadiness(10, null).ok, true);
  assert.equal(runReadiness(21, 14).ok, false);
  assert.equal(runReadiness(42, 29).ok, false);
  assert.equal(runReadiness(21, 15).ok, true);
});
test('splits interpolados não duplicam km, classificam pelo segmento e tolerância', () => {
  const plan = buildRunPlan({ distanceKm: 10, goalSeconds: 3300 })!;
  const first = crossedRunSplits(plan, { distanceKm: 0, elapsedSec: 0 }, { distanceKm: 2, elapsedSec: 680 }, [], 0);
  assert.deepEqual(first.added, [1, 2].map(km => ({ km, paceSecPerKm: 340, inTarget: true })));
  const second = crossedRunSplits(plan, { distanceKm: 2, elapsedSec: 680 }, { distanceKm: 3, elapsedSec: 1080 }, first.added, first.boundarySec);
  assert.deepEqual(second.added, [{ km: 3, paceSecPerKm: 400, inTarget: false }]);
  assert.equal(crossedRunSplits(plan, { distanceKm: 3, elapsedSec: 1080 }, { distanceKm: 3, elapsedSec: 1100 }, [...first.added, ...second.added], 1080).added.length, 0);
});
test('guia usa somente amostras recebidas e reinicia a cada corrida', () => {
  const plan = buildRunPlan({ distanceKm: 10, goalSeconds: 3300 })!;
  const guide = new RunGuide(plan);
  assert.equal(guide.update({ elapsedSec: 0, distanceKm: 0, livePaceSecPerKm: null })?.kind, 'start');
  assert.equal(guide.update({ elapsedSec: 1, distanceKm: 0, livePaceSecPerKm: null }), null);
  assert.equal(new RunGuide(plan).update({ elapsedSec: 0, distanceKm: 0, livePaceSecPerKm: null })?.kind, 'start');
  assert.equal(buildRunPlan({ distanceKm: 21, goalSeconds: 7200 })?.hydrationNote, null);
  assert.equal(buildRunPlan({ distanceKm: 42, goalSeconds: 14400 })?.hydrationNote, null);
});