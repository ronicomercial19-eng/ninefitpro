import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizePushPreferences } from '../pushPreferences';
import {
  antiSpamDecision, duePushes, pickPush,
  type SentPush, type StudentDayState,
} from '../pushSchedule';

// America/Sao_Paulo = UTC-3. 2026-12-24 is a Thursday.
const at = (hhmm: string) => new Date(`2026-12-24T${hhmm}:00-03:00`);

const emptyDay: StudentDayState = {
  hasWorkoutToday: true, syncDone: false, waterMl: 0, mealsToday: 0,
  eveningMealDone: false, menteDone: false, trainingStarted: false,
  trainingDone: false, daysSinceActivity: 0,
};
const prefs = (raw?: unknown) => normalizePushPreferences(raw);
const slots = (raw: unknown, state: StudentDayState, now: Date) =>
  duePushes(prefs(raw), state, now).map((p) => p.slot);

test('água 1 às 09:30 só se 0 ml; já bebeu não manda', () => {
  assert.deepEqual(slots(null, emptyDay, at('09:30')), ['agua_1']);
  assert.deepEqual(slots(null, { ...emptyDay, waterMl: 500 }, at('09:30')), []);
  assert.deepEqual(slots(null, emptyDay, at('09:50')), []); // janela passou
});

test('água 2/3 respeitam 50%/80% da meta e deep link de 1 toque', () => {
  const [agua2] = duePushes(prefs(), { ...emptyDay, waterMl: 500 }, at('14:00'));
  assert.equal(agua2.slot, 'agua_2');
  assert.equal(agua2.url, '/9fit/hub?registro=agua');
  assert.match(agua2.body, /1500 ml/);
  assert.deepEqual(slots(null, { ...emptyDay, waterMl: 1200 }, at('14:00')), []);
  assert.deepEqual(slots(null, { ...emptyDay, waterMl: 1700 }, at('19:00')), []);
});

test('treino -2h/na hora/atrasado exige horário configurado e dia de treino', () => {
  const raw = { pushSchedule: { trainingTime: '18:00' } };
  assert.deepEqual(slots(raw, emptyDay, at('16:00')), ['treino_2h', 'mente']);
  assert.deepEqual(slots(raw, emptyDay, at('18:00')), ['treino_hora']);
  assert.deepEqual(slots(raw, emptyDay, at('18:40')), ['treino_atrasado']);
  // Sem horário: não inventa. Já treinou: não manda. Sem treino hoje: não manda.
  assert.deepEqual(slots(null, emptyDay, at('18:00')), []);
  assert.deepEqual(slots(raw, { ...emptyDay, trainingDone: true }, at('18:00')), []);
  assert.deepEqual(slots(raw, { ...emptyDay, hasWorkoutToday: false }, at('18:00')), []);
  assert.deepEqual(slots(raw, { ...emptyDay, trainingStarted: true }, at('18:00')), []);
});

test('refeição/mente/fechamento/resgate com já-fez', () => {
  assert.deepEqual(slots(null, emptyDay, at('12:30')), ['almoco']);
  assert.deepEqual(slots(null, { ...emptyDay, mealsToday: 1 }, at('12:30')), []);
  assert.deepEqual(slots(null, { ...emptyDay, eveningMealDone: true }, at('20:00')), []);
  assert.deepEqual(slots(null, { ...emptyDay, menteDone: true }, at('16:00')), []);
  const [fecha] = duePushes(prefs(), { ...emptyDay, waterMl: 2000, mealsToday: 2 }, at('21:00'));
  assert.equal(fecha.slot, 'fechamento');
  assert.equal(fecha.category, 'mente');
  assert.equal(fecha.url, '/9fit/hub?registro=mente');
  const done: StudentDayState = {
    ...emptyDay, waterMl: 2000, mealsToday: 2, menteDone: true, trainingDone: true,
  };
  assert.deepEqual(slots(null, done, at('21:00')), []);
  assert.deepEqual(slots(null, { ...emptyDay, daysSinceActivity: 3 }, at('10:00')), ['resgate_3']);
  assert.deepEqual(slots(null, { ...emptyDay, daysSinceActivity: 20 }, at('10:00')), []);
});

const sent = (category: string, slotKey: string, when: Date, engaged = true): SentPush =>
  ({ category, slotKey, sentAt: when, engaged });

test('anti-spam: silêncio 22h-06h, teto 5/dia, dedupe de slot', () => {
  const [agua] = duePushes(prefs(), emptyDay, at('09:30'));
  assert.equal(antiSpamDecision(prefs(), agua, [], at('09:30')), null);
  assert.equal(
    antiSpamDecision(prefs(), agua, [sent('agua', agua.slotKey, at('09:30'))], at('09:30')),
    'already_sent');
  const five = ['07:00', '08:00', '09:00', '10:00', '11:00'].map((h, i) =>
    sent('treino', `2026-12-24:x${i}`, at(h)));
  assert.equal(antiSpamDecision(prefs(), agua, five, at('12:30')), 'daily_cap');
  // Slot das 21h avaliado às 22:30 cai no silêncio do mapa.
  const [fecha] = duePushes(prefs(), emptyDay, at('21:00'));
  assert.equal(antiSpamDecision(prefs(), fecha, [], at('22:30')), 'quiet_hours');
  assert.equal(antiSpamDecision(prefs(), fecha, [], new Date('2026-12-24T05:30:00-03:00')), 'quiet_hours');
});

test('anti-spam: espaçamento 90min não-treino; treino fura a fila', () => {
  const raw = { pushSchedule: { trainingTime: '18:00' } };
  const candidates = duePushes(prefs(raw), emptyDay, at('16:00')); // treino_2h + mente
  const history = [sent('agua', '2026-12-24:agua_2', at('15:00'))];
  const picked = pickPush(prefs(raw), candidates, history, at('16:00'));
  assert.equal(picked.push?.slot, 'treino_2h');
  const mente = candidates.find((c) => c.slot === 'mente')!;
  assert.equal(antiSpamDecision(prefs(raw), mente, history, at('16:00')), 'min_gap');
  assert.equal(antiSpamDecision(prefs(raw), mente, history, at('16:31')), null);
});

test('anti-spam: 3 ignorados seguidos pausam a categoria por 7 dias', () => {
  const [agua] = duePushes(prefs(), emptyDay, at('09:30'));
  const ignored = [21, 22, 23].map((d) =>
    sent('agua', `2026-12-${d}:agua_1`, new Date(`2026-12-${d}T09:30:00-03:00`), false));
  assert.equal(antiSpamDecision(prefs(), agua, ignored, at('09:30')), 'category_paused');
  // Engajou no último: não pausa. Passou 7 dias do 3º: libera.
  const engaged = [...ignored.slice(0, 2), { ...ignored[2], engaged: true }];
  assert.equal(antiSpamDecision(prefs(), agua, engaged, at('09:30')), null);
  assert.equal(
    antiSpamDecision(prefs(), agua, ignored, new Date('2026-12-31T09:30:00-03:00')), null);
});

test('comercial desligado por padrão bloqueia no anti-spam', () => {
  const candidate = {
    slot: 'comercial_recorde' as const, slotKey: '2026-12-24:comercial_recorde',
    category: 'comercial' as const, title: 'Recorde', body: 'x',
    url: '/9fit/hub', priority: 10,
  };
  assert.equal(antiSpamDecision(prefs(), candidate, [], at('12:00')), 'category_disabled');
  const optedIn = prefs({ pushCategories: { comercial: true } });
  assert.equal(antiSpamDecision(optedIn, candidate, [], at('12:00')), null);
  const recent = [sent('comercial', '2026-12-20:comercial_recorde',
    new Date('2026-12-20T12:00:00-03:00'))];
  assert.equal(antiSpamDecision(optedIn, candidate, recent, at('12:00')), 'comercial_weekly_cap');
});
