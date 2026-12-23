import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeExerciseDisplayName, exerciseDisplayNotes, localizeExerciseNote } from '../workoutDose';

test('translated student labels preserve variations and guidance', () => {
  assert.equal(normalizeExerciseDisplayName('Lower Body Activation Routine'), 'Ativação dos membros inferiores');
  assert.equal(normalizeExerciseDisplayName('WALL SIT WITH REACH (A)'), 'Agachamento isométrico na parede com alcance dos braços (A)');
  assert.equal(exerciseDisplayNotes('Bracing abdominal por 6s'), 'Estabilização abdominal por 6s');
  assert.equal(localizeExerciseNote('3x8 sem carga'), '3x8 sem carga');
});
