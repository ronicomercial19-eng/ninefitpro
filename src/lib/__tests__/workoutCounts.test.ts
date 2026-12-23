import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { planClockState, workoutMilestone, WORKOUT_COUNT_LABELS } from '../workoutCounts';

describe('workoutMilestone', () => {
  it('7 treinos é progresso rumo ao marco de 10, não conquista desbloqueada', () => {
    const milestone = workoutMilestone(7);
    assert.equal(milestone?.reached, false);
    assert.equal(milestone?.current, 7);
    assert.equal(milestone?.label, 'Primeiros 10 treinos · 7/10 no histórico');
  });

  it('marco só é atingido com 10 ou mais no histórico', () => {
    assert.equal(workoutMilestone(9)?.reached, false);
    assert.equal(workoutMilestone(10)?.reached, true);
    assert.equal(workoutMilestone(12)?.current, 10);
    assert.match(workoutMilestone(12)?.label ?? '', /marco atingido/);
  });

  it('sem leitura não inventa zero', () => {
    assert.equal(workoutMilestone(null), null);
    assert.equal(workoutMilestone(undefined), null);
    assert.equal(workoutMilestone(Number.NaN), null);
  });
});

describe('rótulos de janela', () => {
  it('30 dias e histórico nunca compartilham o mesmo rótulo', () => {
    assert.notEqual(WORKOUT_COUNT_LABELS.last30d, WORKOUT_COUNT_LABELS.history);
    assert.match(WORKOUT_COUNT_LABELS.last30d, /30 dias/);
    assert.match(WORKOUT_COUNT_LABELS.history, /histórico/);
  });
});

describe('planClockState', () => {
  it('semana 10 de 48 é plano ativo', () => {
    assert.equal(planClockState(10, 48), 'active');
  });

  it('semana clampada no total não finge vigência', () => {
    assert.equal(planClockState(48, 48), 'last-or-finished');
    assert.equal(planClockState(52, 48), 'last-or-finished');
  });

  it('sem semana ou sem total não afirma estado', () => {
    assert.equal(planClockState(null, 48), 'unknown');
    assert.equal(planClockState(10, 0), 'unknown');
  });
});
