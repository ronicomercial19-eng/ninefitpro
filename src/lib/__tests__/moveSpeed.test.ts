import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { moveDopplerSpeedKmh, moveSmoothSpeed } from '../moveMetrics';

describe('moveDopplerSpeedKmh', () => {
  it('converte m/s em km/h quando a leitura é válida', () => {
    assert.ok(Math.abs(moveDopplerSpeedKmh(3, 5) - 10.8) < 1e-5);
    assert.equal(moveDopplerSpeedKmh(0, 5), 0);
  });
  it('descarta leitura ausente, negativa, absurda ou imprecisa', () => {
    assert.equal(moveDopplerSpeedKmh(null, 5), null);
    assert.equal(moveDopplerSpeedKmh(undefined, 5), null);
    assert.equal(moveDopplerSpeedKmh(-1, 5), null);
    assert.equal(moveDopplerSpeedKmh(15, 5), null);
    assert.equal(moveDopplerSpeedKmh(3, 40), null);
  });
});

describe('moveSmoothSpeed', () => {
  it('começa direto no valor novo quando não há velocidade anterior', () => {
    assert.equal(moveSmoothSpeed(0, 10), 10);
  });
  it('suaviza a mudança entre leituras', () => {
    assert.ok(Math.abs(moveSmoothSpeed(10, 20) - 13.5) < 1e-5);
  });
  it('ignora leitura inválida mantendo a anterior', () => {
    assert.equal(moveSmoothSpeed(10, Number.NaN), 10);
  });
});
