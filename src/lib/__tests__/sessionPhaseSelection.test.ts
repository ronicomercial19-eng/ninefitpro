import test from 'node:test';
import assert from 'node:assert/strict';
import {
  populatedSessionPhases,
  resolveInitialSessionPhase,
  nextPopulatedSessionPhase,
  sessionPhaseSummary,
  sessionPhaseHeading,
} from '../sessionPhaseSelection';

const onlyTraining = [{ sets: 3 }, { sets: 2 }];
const full = [{ sets: 1, _bloco: 'neural' }, { sets: 3 }, { sets: 1, _bloco: 'reset' }];

test('sessão só com Treino abre no Treino, não na Preparação vazia', () => {
  assert.deepEqual(populatedSessionPhases(onlyTraining), ['training']);
  assert.equal(resolveInitialSessionPhase(onlyTraining, 'preparation'), 'training');
  assert.equal(resolveInitialSessionPhase(onlyTraining, 'recovery'), 'training');
  assert.equal(sessionPhaseSummary(onlyTraining), '1 de 3 fases com etapas publicadas · sem etapas: Preparação e Pós-treino');
});

test('fase preferida populada é respeitada; sessão completa resume 3 de 3', () => {
  assert.equal(resolveInitialSessionPhase(full, 'recovery'), 'recovery');
  assert.equal(resolveInitialSessionPhase(full), 'preparation');
  assert.equal(sessionPhaseSummary(full), '3 de 3 fases com etapas publicadas');
});

test('sem nenhuma etapa mantém a preferida e não inventa fase', () => {
  assert.equal(resolveInitialSessionPhase([], 'preparation'), 'preparation');
  assert.equal(nextPopulatedSessionPhase([], 'preparation'), null);
  assert.equal(sessionPhaseSummary([]), '0 de 3 fases com etapas publicadas · sem etapas: Preparação e Treino e Pós-treino');
});

test('CTA de fase vazia aponta para a próxima fase populada', () => {
  assert.equal(nextPopulatedSessionPhase(onlyTraining, 'preparation'), 'training');
  assert.equal(nextPopulatedSessionPhase(onlyTraining, 'recovery'), 'training');
  assert.equal(nextPopulatedSessionPhase(full, 'training'), 'recovery');
});


test('título da sessão conta só as fases publicadas', () => {
  assert.equal(sessionPhaseHeading(onlyTraining), 'Sua sessão em uma fase publicada');
  assert.equal(sessionPhaseHeading(full), 'Sua sessão em três fases');
  assert.equal(sessionPhaseHeading([]), 'Fases da sessão');
  assert.equal(
    sessionPhaseHeading([{ sets: 1, _bloco: 'neural' }, { sets: 3 }]),
    'Sua sessão em duas fases publicadas',
  );
});
