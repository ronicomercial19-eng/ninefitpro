import test from 'node:test';
import assert from 'node:assert/strict';
import { exerciseSessionPhase, phaseExerciseIndexes, phaseProgress } from '../workoutPhases';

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
