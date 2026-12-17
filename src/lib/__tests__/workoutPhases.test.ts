import test from 'node:test';
import assert from 'node:assert/strict';
import { exerciseSessionPhase, phaseExerciseIndexes, phaseProgress, sessionExercisesForDay } from '../workoutPhases';

test('prescription blocks map to three session phases without guessing from exercise names', () => {
  assert.equal(exerciseSessionPhase({name:'Alongamento de quadril'}), 'training');
  for (const block of ['neural','integration','integração']) assert.equal(exerciseSessionPhase({_bloco:block}), 'preparation');
  assert.equal(exerciseSessionPhase({observations:{session_phase:'recovery'}}), 'recovery');
  assert.equal(exerciseSessionPhase({bloco:'reset'}), 'recovery');
  assert.equal(exerciseSessionPhase({notes:'Reset: caminhada 4 min'}), 'recovery');
  assert.equal(exerciseSessionPhase({notes:'Não fazer reset sem orientação'}), 'training');
  assert.equal(exerciseSessionPhase({session_phase:'training',_bloco:'reset'}), 'training');
});
test('phase switching preserves canonical exercise indexes and does not complete sets', () => {
  const exercises=[{sets:2,_bloco:'neural'},{sets:3},{sets:1,_bloco:'reset'},{sets:2}];
  const completed={'1':[true,false,true], '2':[true]};
  assert.deepEqual(phaseExerciseIndexes(exercises,'training'), [1,3]);
  assert.deepEqual(phaseProgress(exercises,phaseExerciseIndexes(exercises,'training'),completed), {total:5,done:2,complete:false});
  assert.deepEqual(phaseProgress(exercises,phaseExerciseIndexes(exercises,'recovery'),completed), {total:1,done:1,complete:true});
  assert.deepEqual(phaseProgress(exercises,[],completed), {total:0,done:0,complete:false});
  assert.deepEqual(completed, {'1':[true,false,true],'2':[true]});
});
test('a weekly assignment presents the same ordered day to Today and the player', () => {
  const exercises=[{name:'Dia 1',training_day:'segunda',sets:3},{name:'Ativação',training_day:'quinta',sets:1,session_phase:'preparation'},{name:'Treino',training_day:'quinta',sets:3}];
  const session=sessionExercisesForDay(exercises,'quinta');
  assert.deepEqual(session.map(exercise=>exercise.name),['Ativação','Treino']);
  assert.deepEqual(phaseExerciseIndexes(session,'training'),[1]);
  assert.equal(exercises.length,3);
  const daily=[{name:'Sessão única',sets:3}];
  assert.equal(sessionExercisesForDay(daily,'quinta'),daily);
});
