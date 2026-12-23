import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  classifyPushCategory, isQuietHour, normalizePushPreferences,
  pushSkipReason, safePushUrl, serializePushPreferences,
} from '../pushPreferences';

test('defaults: everything on, quiet hours off', () => {
  const prefs = normalizePushPreferences(null);
  assert.equal(prefs.push, true);
  assert.deepEqual(prefs.categories, { treino: true, refeicao: true, agua: true, mensagens: true });
  assert.equal(prefs.quietHours.enabled, false);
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
