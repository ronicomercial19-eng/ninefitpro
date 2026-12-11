import test from 'node:test';
import assert from 'node:assert/strict';
import { canRenderLoginImmediately } from '../publicBootstrap';
test('only plain login pages render before session restoration', () => {
  for (const path of ['/9fit', '/9fit/login', '/login', '/auth']) assert.equal(canRenderLoginImmediately('https://example.com' + path), true);
  for (const path of ['/9fit/os', '/app', '/auth/callback', '/9fit/pagamento/retorno', '/9fit?code=oauth', '/9fit#access_token=x&refresh_token=y', '/auth?access_token=x', '/auth?error=denied']) assert.equal(canRenderLoginImmediately('https://example.com' + path), false, path);
});
