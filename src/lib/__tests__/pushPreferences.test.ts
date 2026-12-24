import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  classifyPushCategory, isQuietHour, normalizePushPreferences,
  pushSkipReason, safePushUrl, serializePushPreferences,
} from '../pushPreferences';

test('defaults: training categories on, comercial OFF, quiet hours off', () => {
  const prefs = normalizePushPreferences(null);
  assert.equal(prefs.push, true);
  assert.deepEqual(prefs.categories, {
    treino: true, refeicao: true, agua: true, mente: true,
    resgate: true, mensagens: true, comercial: false,
  });
  assert.equal(prefs.quietHours.enabled, false);
  // Mapa anti-spam defaults: teto 5/dia, silêncio 22h-06h, gap 90min.
  assert.equal(prefs.schedule.dailyCap, 5);
  assert.equal(prefs.schedule.quietStart, '22:00');
  assert.equal(prefs.schedule.quietEnd, '06:00');
  assert.equal(prefs.schedule.minGapMinutes, 90);
  assert.equal(prefs.schedule.trainingTime, null);
});

test('comercial only on explicit opt-in; schedule config is bounded', () => {
  assert.equal(normalizePushPreferences({ pushCategories: { comercial: true } }).categories.comercial, true);
  const prefs = normalizePushPreferences({
    pushSchedule: { trainingTime: '18:30', dailyCap: 99, trainingDays: [1, 3, 5, 9] },
  });
  assert.equal(prefs.schedule.trainingTime, '18:30');
  assert.equal(prefs.schedule.dailyCap, 10);
  assert.deepEqual(prefs.schedule.trainingDays, [1, 3, 5]);
  assert.deepEqual(normalizePushPreferences(serializePushPreferences(prefs)), prefs);
});

test('stored preferences merge and round-trip without losing opt-outs', () => {
  const prefs = normalizePushPreferences({
    push: true,
    pushCategories: { agua: false },
    quietHours: { enabled: true, start: '23:30', end: '06:15', timezone: 'America/Sao_Paulo' },
  });
  assert.equal(prefs.categories.agua, false);
  assert.equal(prefs.categories.treino, true);
  assert.deepEqual(normalizePushPreferences(serializePushPreferences(prefs)), prefs);
  assert.equal(normalizePushPreferences({ quietHours: { start: '99:99' } }).quietHours.start, '22:00');
});

test('classifies by type/title/url, water before meal', () => {
  assert.equal(classifyPushCategory({ title: 'Hora de beber água' }), 'agua');
  assert.equal(classifyPushCategory({ type: 'reminder', action_url: '/9fit/dieta' }), 'refeicao');
  assert.equal(classifyPushCategory({ title: 'Nova mensagem da equipe' }), 'mensagens');
  assert.equal(classifyPushCategory({ title: 'Nova periodização atribuída' }), 'treino');
  assert.equal(classifyPushCategory({ title: 'Aviso geral' }), 'geral');
});

test('quiet window wraps midnight in America/Sao_Paulo (UTC-3)', () => {
  const prefs = normalizePushPreferences({ quietHours: { enabled: true, start: '22:00', end: '07:00' } });
  assert.equal(isQuietHour(prefs, new Date('2026-12-23T02:00:00Z')), true); // 23:00 local
  assert.equal(isQuietHour(prefs, new Date('2026-12-23T09:30:00Z')), true); // 06:30 local
  assert.equal(isQuietHour(prefs, new Date('2026-12-23T15:00:00Z')), false); // 12:00 local
});

test('skip reasons: master switch, category, quiet; geral only obeys master/quiet', () => {
  const noon = new Date('2026-12-23T15:00:00Z');
  assert.equal(pushSkipReason(normalizePushPreferences({ push: false }), 'geral', noon), 'push_disabled');
  assert.equal(pushSkipReason(normalizePushPreferences({ pushCategories: { treino: false } }), 'treino', noon), 'category_disabled');
  assert.equal(pushSkipReason(normalizePushPreferences({ pushCategories: { treino: false } }), 'geral', noon), null);
  const quiet = normalizePushPreferences({ quietHours: { enabled: true, start: '22:00', end: '07:00' } });
  assert.equal(pushSkipReason(quiet, 'mensagens', new Date('2026-12-23T02:00:00Z')), 'quiet_hours');
});

test('deep link only accepts internal app routes', () => {
  assert.equal(safePushUrl('/9fit/train'), '/9fit/train');
  assert.equal(safePushUrl('https://evil.example/steal'), '/9fit/notificacoes');
  assert.equal(safePushUrl('javascript:alert(1)'), '/9fit/notificacoes');
  assert.equal(safePushUrl(null), '/9fit/notificacoes');
});
