import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  inactiveDaysSince,
  isQuietHourSaoPaulo,
  rescueDecision,
  rpeAlertDecision,
} from '../../../supabase/functions/_shared/smartNotifications';

const NOW = new Date('2026-12-24T13:00:00Z'); // 10:00 BRT
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);

test('resgate: sumido há mais de 3 dias, sem resgate recente, manda', () => {
  assert.deepEqual(
    rescueDecision({ inactiveDays: 5, lastRescueAt: null, lastPushRescueAt: null, now: NOW }),
    { send: true, reason: null },
  );
});

test('resgate: quem nunca treinou não é resgatado (onboarding é outra porta)', () => {
  assert.equal(
    rescueDecision({ inactiveDays: null, lastRescueAt: null, lastPushRescueAt: null, now: NOW }).reason,
    'no_history',
  );
});

test('resgate: ativo há 3 dias ou menos não recebe', () => {
  assert.equal(
    rescueDecision({ inactiveDays: 3, lastRescueAt: null, lastPushRescueAt: null, now: NOW }).reason,
    'active_recently',
  );
});

test('resgate: cooldown de 7 dias impede spam diário', () => {
  assert.equal(
    rescueDecision({ inactiveDays: 10, lastRescueAt: daysAgo(2), lastPushRescueAt: null, now: NOW }).reason,
    'cooldown',
  );
  assert.equal(
    rescueDecision({ inactiveDays: 12, lastRescueAt: daysAgo(8), lastPushRescueAt: null, now: NOW }).send,
    true,
  );
});

test('resgate: push-scheduler do #198 já resgatou, aqui não duplica', () => {
  assert.equal(
    rescueDecision({ inactiveDays: 5, lastRescueAt: null, lastPushRescueAt: daysAgo(2), now: NOW }).reason,
    'push_scheduler_recent',
  );
});

test('RPE: alerta no máximo 1x a cada 7 dias por aluno', () => {
  assert.equal(rpeAlertDecision({ trigger: true, lastAlertAt: daysAgo(1), now: NOW }).reason, 'cooldown');
  assert.equal(rpeAlertDecision({ trigger: true, lastAlertAt: daysAgo(8), now: NOW }).send, true);
  assert.equal(rpeAlertDecision({ trigger: false, lastAlertAt: null, now: NOW }).reason, 'no_trigger');
});

test('silêncio 22h-06h America/Sao_Paulo', () => {
  assert.equal(isQuietHourSaoPaulo(new Date('2026-12-24T13:00:00Z')), false); // 10:00 BRT
  assert.equal(isQuietHourSaoPaulo(new Date('2026-12-25T02:00:00Z')), true); // 23:00 BRT
  assert.equal(isQuietHourSaoPaulo(new Date('2026-12-24T08:00:00Z')), true); // 05:00 BRT
  assert.equal(isQuietHourSaoPaulo(new Date('2026-12-24T09:00:00Z')), false); // 06:00 BRT
});

test('inactiveDaysSince conta dias inteiros e trata sem histórico', () => {
  assert.equal(inactiveDaysSince('2026-12-20', NOW), 4);
  assert.equal(inactiveDaysSince('2026-12-24', NOW), 0);
  assert.equal(inactiveDaysSince(null, NOW), null);
  assert.equal(inactiveDaysSince(undefined, NOW), null);
});
