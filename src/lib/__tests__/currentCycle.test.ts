import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveCurrentCycle } from '../currentCycle';

const today = '2026-12-23';

test('ciclo publicado vigente vence a periodização ativa', () => {
  const result = deriveCurrentCycle({
    publishedCycles: [{ id: 'c1', title: 'Base', start_date: '2026-12-01', end_date: '2027-01-11', weeks: 6 }],
    activePeriodization: { current_phase: 'Progressão', current_week_index: 4 },
    today,
  });
  assert.equal(result.kind, 'published');
  if (result.kind === 'published') assert.equal(result.status, 'vigente');
});

test('sem ciclo publicado, deriva da periodização ativa com rótulo factual', () => {
  const result = deriveCurrentCycle({
    publishedCycles: [],
    activePeriodization: {
      plan_name: 'Plano anual',
      current_phase: 'Fundação',
      current_week_index: 3,
      macrocycle: [{ name: 'Fundação', weeks: 12 }, { name: 'Progressão', duration_weeks: 12 }],
    },
    today,
  });
  assert.equal(result.kind, 'derived');
  if (result.kind === 'derived') {
    assert.equal(result.label, 'Fase atual: Fundação · semana 3 de 24 do plano');
    assert.equal(result.planName, 'Plano anual');
  }
});

test('sem fase nem semana na periodização, nenhum ciclo é inventado', () => {
  assert.deepEqual(
    deriveCurrentCycle({ publishedCycles: [], activePeriodization: { plan_name: 'X' }, today }),
    { kind: 'none' },
  );
  assert.deepEqual(
    deriveCurrentCycle({ publishedCycles: null, activePeriodization: null, today }),
    { kind: 'none' },
  );
});

test('semana inválida ou total menor que a semana não viram número exibido', () => {
  const result = deriveCurrentCycle({
    publishedCycles: [],
    activePeriodization: { current_phase: 'Base', current_week_index: 0, macro_weeks: 2 },
    today,
  });
  assert.equal(result.kind, 'derived');
  if (result.kind === 'derived') assert.equal(result.label, 'Fase atual: Base');
  const incoherent = deriveCurrentCycle({
    publishedCycles: [],
    activePeriodization: { current_phase: 'Base', current_week_index: 30, macro_weeks: 12 },
    today,
  });
  if (incoherent.kind === 'derived') assert.equal(incoherent.label, 'Fase atual: Base · semana 30 do plano');
});

test('ciclo programado e encerrado são nomeados, não fingem vigência', () => {
  const future = deriveCurrentCycle({
    publishedCycles: [{ start_date: '2027-01-05', end_date: '2027-02-15' }],
    activePeriodization: { current_phase: 'Base', current_week_index: 1 },
    today,
  });
  assert.equal(future.kind, 'published');
  if (future.kind === 'published') assert.equal(future.status, 'programado');
  const past = deriveCurrentCycle({
    publishedCycles: [{ start_date: '2026-10-01', end_date: '2026-11-11' }],
    activePeriodization: null,
    today,
  });
  if (past.kind === 'published') assert.equal(past.status, 'encerrado');
});
