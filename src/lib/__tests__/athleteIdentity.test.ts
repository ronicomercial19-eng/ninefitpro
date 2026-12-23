import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isBrandPlaceholderName,
  isStaleMeasurement,
  measurementAgeDays,
  resolveDisplayName,
} from '../athleteIdentity';

test('nome de marca não é nome de pessoa', () => {
  for (const name of ['NINE', 'NINE PRO', ' 9fit pro ', 'FIT OS', 'Aluno 9FIT', '', null, undefined]) {
    assert.equal(isBrandPlaceholderName(name), true, String(name));
  }
  assert.equal(isBrandPlaceholderName('Fernanda Souza'), false);
});

test('displayName cai atleta -> perfil -> prefixo do e-mail real', () => {
  assert.equal(
    resolveDisplayName({ athleteName: 'NINE PRO', profileName: 'Fernanda Souza', email: 'fernanda@9fit.com' }),
    'Fernanda Souza',
  );
  assert.equal(
    resolveDisplayName({ athleteName: 'NINE', profileName: null, email: 'fernanda@9fit.com' }),
    'fernanda',
  );
  assert.equal(
    resolveDisplayName({ athleteName: 'Fernanda Souza', profileName: 'Outro', email: 'x@y.com' }),
    'Fernanda Souza',
  );
  assert.equal(resolveDisplayName({}), 'Atleta');
});

test('medição antiga é stale, recente não, sem data não inventa', () => {
  const now = new Date('2026-12-23T12:00:00Z');
  assert.equal(isStaleMeasurement('2026-11-01', now), true);
  assert.equal(isStaleMeasurement('2026-12-22', now), false);
  assert.equal(isStaleMeasurement(null, now), false);
  assert.equal(measurementAgeDays('2026-12-22T12:00:00Z', now), 1);
  assert.equal(measurementAgeDays('lixo', now), null);
});
