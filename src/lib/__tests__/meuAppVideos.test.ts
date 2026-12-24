import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MEU_APP_VIDEOS,
  meuAppVideoModules,
  meuAppVideosPublished,
  resolveMeuAppVideo,
} from '../../config/meuAppVideos';

test('catálogo tem os 6 módulos, nenhum vídeo inventado, todos com roteiro e próximo passo', () => {
  assert.deepEqual(
    MEU_APP_VIDEOS.map((m) => m.id),
    ['inicio-sync', 'registros', 'train', 'hub', 'ron', 'progresso'],
  );
  for (const module of MEU_APP_VIDEOS) {
    assert.equal(module.videoUrl, '', `${module.id} não pode fingir vídeo publicado`);
    assert.ok(module.script.length >= 3, `${module.id} precisa de roteiro`);
    assert.ok(module.nextStep.trim().length > 0, `${module.id} precisa de próximo passo`);
  }
  assert.equal(meuAppVideosPublished(meuAppVideoModules({})), 0);
});

test('vazio é gravação pendente; arquivo https e caminho do app tocam como file', () => {
  assert.deepEqual(resolveMeuAppVideo(''), { kind: 'pending' });
  assert.deepEqual(resolveMeuAppVideo('   '), { kind: 'pending' });
  assert.deepEqual(resolveMeuAppVideo(null), { kind: 'pending' });
  assert.deepEqual(resolveMeuAppVideo(undefined), { kind: 'pending' });
  assert.deepEqual(
    resolveMeuAppVideo('https://cdn.example.com/videos/inicio.mp4?token=abc'),
    { kind: 'file', src: 'https://cdn.example.com/videos/inicio.mp4?token=abc' },
  );
  assert.deepEqual(resolveMeuAppVideo('/videos/train.webm'), { kind: 'file', src: '/videos/train.webm' });
});

test('YouTube vira embed youtube-nocookie, nunca a página do watch', () => {
  const embed = { kind: 'youtube', embedUrl: 'https://www.youtube-nocookie.com/embed/abc123XYZ_-?rel=0' };
  assert.deepEqual(resolveMeuAppVideo('https://www.youtube.com/watch?v=abc123XYZ_-'), embed);
  assert.deepEqual(resolveMeuAppVideo('https://youtu.be/abc123XYZ_-'), embed);
  assert.deepEqual(resolveMeuAppVideo('https://www.youtube.com/shorts/abc123XYZ_-'), embed);
  assert.deepEqual(resolveMeuAppVideo('https://www.youtube.com/embed/abc123XYZ_-'), embed);
});

test('URL insegura ou arbitrária é recusada e não toca', () => {
  for (const raw of [
    'http://cdn.example.com/video.mp4',
    'javascript:alert(1)',
    'data:video/mp4;base64,AAAA',
    '//evil.example.com/video.mp4',
    'https://example.com/pagina-qualquer',
    'https://www.youtube.com/watch?v=!!invalido!!',
    'https://www.youtube.com/watch',
    '/videos/sem-extensao',
    'não é url',
  ]) {
    assert.deepEqual(resolveMeuAppVideo(raw), { kind: 'invalid' }, raw);
  }
});

test('variável de ambiente publica sem mexer em código e vence o catálogo', () => {
  const modules = meuAppVideoModules({
    VITE_MEU_APP_VIDEO_INICIO_SYNC: 'https://www.youtube.com/watch?v=abc123XYZ_-',
    VITE_MEU_APP_VIDEO_TRAIN: '  ',
  });
  assert.equal(modules[0].source.kind, 'youtube');
  assert.deepEqual(modules[2].source, { kind: 'pending' });
  assert.equal(meuAppVideosPublished(modules), 1);
});
