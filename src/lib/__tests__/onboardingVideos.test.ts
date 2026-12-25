import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ONBOARDING_VIDEOS,
  onboardingEnvKey,
  onboardingEventKey,
  onboardingVideoForRoute,
  onboardingVideosPublished,
} from '../../config/onboardingVideos';

const url = (id: string) => `https://cdn.example.com/onboarding/${id}.mp4`;
const envFor = (...ids: string[]) =>
  Object.fromEntries(ids.map((id) => [onboardingEnvKey(id), url(id)]));

test('catálogo: 30 vídeos, ids únicos, assinatura negócio só 17/28/29', () => {
  assert.equal(ONBOARDING_VIDEOS.length, 30);
  assert.equal(new Set(ONBOARDING_VIDEOS.map((v) => v.id)).size, 30);
  assert.deepEqual(
    ONBOARDING_VIDEOS.filter((v) => v.signature === 'rony-napoleao').map((v) => v.num),
    ['17', '28', '29'],
  );
  for (const v of ONBOARDING_VIDEOS) {
    assert.ok(v.route.startsWith('/9fit/'), v.id);
    assert.ok(v.fileName.endsWith('.mp4'), v.id);
  }
  assert.equal(onboardingEventKey('ajuste-treino'), 'tour_ajuste_treino');
});

test('sem env publicada, primeiro clique não interrompe', () => {
  assert.equal(onboardingVideosPublished({}), 0);
  assert.equal(onboardingVideoForRoute('/9fit/dieta', {}, new Set()), null);
  assert.equal(
    onboardingVideoForRoute('/9fit/dieta', { VITE_ONBOARDING_VIDEO_DIETA: 'http://x/v.mp4' }, new Set()),
    null,
  );
});

test('publicado e não visto aparece; visto/pulado nunca repete', () => {
  const env = envFor('dieta');
  assert.equal(onboardingVideoForRoute('/9fit/dieta', env, new Set())?.id, 'dieta');
  assert.equal(onboardingVideoForRoute('/9fit/dieta', env, new Set(['dieta'])), null);
  assert.equal(onboardingVideoForRoute('/9fit/move', env, new Set()), null);
});

test('/9fit/os é fila: 01 Início antes do 02 Registros', () => {
  const env = envFor('inicio-sync', 'registros');
  assert.equal(onboardingVideoForRoute('/9fit/os', env, new Set())?.id, 'inicio-sync');
  assert.equal(onboardingVideoForRoute('/9fit/os', env, new Set(['inicio-sync']))?.id, 'registros');
  assert.equal(
    onboardingVideoForRoute('/9fit/os', env, new Set(['inicio-sync', 'registros'])),
    null,
  );
});

test('env legada do Meu App publica os 01–06; nova vence', () => {
  const legacy = { VITE_MEU_APP_VIDEO_RON: url('ron-legado') };
  assert.equal(onboardingVideoForRoute('/9fit/ron', legacy, new Set())?.source.kind, 'file');
  const both = { ...legacy, VITE_ONBOARDING_VIDEO_RON: url('ron-novo') };
  const found = onboardingVideoForRoute('/9fit/ron', both, new Set());
  assert.deepEqual(found?.source, { kind: 'file', src: url('ron-novo') });
});

test('protocolos casa sub-rota e habit-flow casa alias; resto exato', () => {
  const env = envFor('protocolos', 'habit-flow', 'progresso');
  assert.equal(onboardingVideoForRoute('/9fit/protocols/sono/1', env, new Set())?.id, 'protocolos');
  assert.equal(onboardingVideoForRoute('/9fit/habitflow', env, new Set())?.id, 'habit-flow');
  assert.equal(onboardingVideoForRoute('/9fit/progresso/historico', env, new Set()), null);
});
