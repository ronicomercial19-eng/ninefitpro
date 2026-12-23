import test from 'node:test';
import assert from 'node:assert/strict';
import { enqueueOperation, isNetworkFailure, parseOfflineQueue, type OfflineOperation } from '../offlineQueue';
import { isDayCacheStale, parseDietDayCache, type DietDayCache } from '../dayCache';

const op = (id: string, userId = 'u1'): OfflineOperation => ({
  id,
  kind: 'nutrition_log',
  userId,
  createdAt: 1,
  payload: { athlete_id: 'a1', meal_name: 'Almoço', calories: 600, protein: 40, carbs: 70, fat: 20, date: '2026-12-23' },
});

test('fila separa por usuário e ignora lixo', () => {
  const raw = JSON.stringify([op('1'), op('2', 'outro'), { kind: 'x' }, null]);
  assert.deepEqual(parseOfflineQueue(raw, 'u1').map((item) => item.id), ['1']);
  assert.deepEqual(parseOfflineQueue('não-json', 'u1'), []);
  assert.deepEqual(parseOfflineQueue(null, 'u1'), []);
});

test('reenfileirar o mesmo id substitui, não duplica', () => {
  const next = enqueueOperation([op('1'), op('2')], op('1'));
  assert.deepEqual(next.map((item) => item.id), ['2', '1']);
});

test('falha de rede é distinguida de erro de validação', () => {
  assert.equal(isNetworkFailure(new Error('Failed to fetch'), true), true);
  assert.equal(isNetworkFailure(new Error('qualquer'), false), true);
  assert.equal(isNetworkFailure(new Error('violates check constraint'), true), false);
});

const cache = (patch: Partial<DietDayCache> = {}): DietDayCache => ({
  athleteId: 'a1',
  date: '2026-12-23',
  savedAt: 1_000_000,
  assignedDiets: [],
  dietMode: 'self_guided',
  caloriesGoal: null,
  todayMeals: [],
  consumed: { calories: 0, protein: 0, carbs: 0, fat: 0 },
  ...patch,
});

test('cache do dia só vale pro mesmo atleta e mesma data', () => {
  const raw = JSON.stringify(cache());
  assert.ok(parseDietDayCache(raw, 'a1', '2026-12-23'));
  assert.equal(parseDietDayCache(raw, 'outro', '2026-12-23'), undefined);
  assert.equal(parseDietDayCache(raw, 'a1', '2026-12-22'), undefined);
});

test('cache velho é marcado stale, não apagado', () => {
  assert.equal(isDayCacheStale(cache(), 1_000_000 + 60_000), false);
  assert.equal(isDayCacheStale(cache(), 1_000_000 + 60 * 60_000), true);
});
