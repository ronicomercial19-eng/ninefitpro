import test from 'node:test';
import assert from 'node:assert/strict';
import { performanceRoute, performanceTarget } from '../performanceContext';
test('performance attribution strips dynamic identity and DOM identifiers', () => {
  assert.equal(performanceRoute('/app/alunos/private-id'), '/app/:page');
  assert.equal(performanceRoute('/9fit'), '/9fit');
  assert.equal(performanceRoute('/invite/person@example.com'), '/:page');
  assert.equal(performanceTarget({ tagName: 'INPUT', value: 'secret', id: 'private' }), 'input');
  assert.equal(performanceTarget({ tagName: 'PERSON-PRIVATE' }), null);
});
