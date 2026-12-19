import { describe, expect, it } from 'vitest';
import { moveDopplerSpeedKmh, moveSmoothSpeed } from './moveMetrics';

describe('moveDopplerSpeedKmh', () => {
  it('converte m/s em km/h quando a leitura é válida', () => {
    expect(moveDopplerSpeedKmh(3, 5)).toBeCloseTo(10.8, 5);
    expect(moveDopplerSpeedKmh(0, 5)).toBe(0);
  });
  it('descarta leitura ausente, negativa, absurda ou imprecisa', () => {
    expect(moveDopplerSpeedKmh(null, 5)).toBeNull();
    expect(moveDopplerSpeedKmh(undefined, 5)).toBeNull();
    expect(moveDopplerSpeedKmh(-1, 5)).toBeNull();
    expect(moveDopplerSpeedKmh(15, 5)).toBeNull();
    expect(moveDopplerSpeedKmh(3, 40)).toBeNull();
  });
});

describe('moveSmoothSpeed', () => {
  it('começa direto no valor novo quando não há velocidade anterior', () => {
    expect(moveSmoothSpeed(0, 10)).toBe(10);
  });
  it('suaviza a mudança entre leituras', () => {
    expect(moveSmoothSpeed(10, 20)).toBeCloseTo(13.5, 5);
  });
  it('ignora leitura inválida mantendo a anterior', () => {
    expect(moveSmoothSpeed(10, Number.NaN)).toBe(10);
  });
});
