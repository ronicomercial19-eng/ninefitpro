import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { withTimeout } from '../withTimeout';

describe('withTimeout', () => {
  it('resolves when the promise settles before the deadline', async () => {
    const result = await withTimeout(Promise.resolve('ok'), 200);
    assert.equal(result, 'ok');
  });

  it('rejects with the original error when the promise rejects before the deadline', async () => {
    await assert.rejects(
      () => withTimeout(Promise.reject(new Error('falha original')), 200),
      /falha original/,
    );
  });

  it('rejects when the promise exceeds the timeout', async () => {
    const slow = new Promise<string>((resolve) => {
      const t = setTimeout(() => resolve('tarde'), 200);
      t.unref?.();
    });
    await assert.rejects(() => withTimeout(slow, 20), /demorou demais/i);
  });
});