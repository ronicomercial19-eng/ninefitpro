import test from 'node:test';
import assert from 'node:assert/strict';
import { createChunkRecovery, isChunkLoadError, recoveryUrl } from '../chunkRecovery';

const error = new TypeError('Failed to fetch dynamically imported module: /assets/Login-old.js');
function fixture() {
  const saved = new Map<string, string>();
  let reloads = 0;
  const options = { release: 'A', storage: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => { saved.set(k, v); } }, online: () => true, safe: () => true, reload: () => { reloads++; } };
  return { options, reloads: () => reloads };
}
test('one automatic recovery per release survives a new document', () => {
  const f = fixture();
  const recover = createChunkRecovery(f.options);
  assert.equal(recover(error), true);
  assert.equal(recover(error), false);
  assert.equal(createChunkRecovery(f.options)(error), false);
  assert.equal(f.reloads(), 1);
  assert.equal(createChunkRecovery({ ...f.options, release: 'B' })(error), true);
});
test('offline, edited/protected pages, and unrelated failures do not reload or consume retry', () => {
  const f = fixture();
  assert.equal(createChunkRecovery({ ...f.options, online: () => false })(error), false);
  assert.equal(createChunkRecovery({ ...f.options, safe: () => false })(error), false);
  assert.equal(createChunkRecovery(f.options)(new Error('invalid password')), false);
  assert.equal(createChunkRecovery(f.options)(error), true);
});
test('blocked storage fails closed without an infinite navigation loop', () => {
  const f = fixture();
  assert.equal(createChunkRecovery({ ...f.options, storage: { getItem: () => { throw new Error('denied'); }, setItem() {} } })(error), false);
  assert.equal(f.reloads(), 0);
});
test('recovery retains destination and browser-compatible import failures are recognized', () => {
  const url = new URL(recoveryUrl('https://example.com/9fit?entry=purchase#section', 'A'));
  assert.equal(url.pathname, '/9fit');
  assert.equal(url.searchParams.get('entry'), 'purchase');
  assert.equal(url.hash, '#section');
  assert.equal(url.searchParams.get('__nine_update'), 'A');
  assert.equal(isChunkLoadError(new TypeError('Importing a module script failed.')), true);
});
