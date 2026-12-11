import test from 'node:test';
import assert from 'node:assert/strict';
import { cyclePublishError } from '../cyclePublishError';
test('permanent database conflict requires review rather than a serialization retry', () => {
  const result = cyclePublishError({ code: '55000', message: 'cycle_dates_already_prescribed' });
  assert.equal(result.conflict, true);
  assert.match(result.message, /Nenhuma sessão/);
  assert.equal(cyclePublishError(new Error('network unavailable')).conflict, false);
});
