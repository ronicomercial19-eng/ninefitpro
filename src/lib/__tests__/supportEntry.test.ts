import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(path, 'utf8');

test('suporte sem promessa de prazo: nenhuma tela promete resposta em 24h', () => {
  for (const path of [
    'src/components/9fit/AppSupport.tsx',
    'src/pages/Support.tsx',
    'src/config/commercialOffer.ts',
    'src/pages/Index.tsx',
  ]) {
    assert.doesNotMatch(read(path), /em até 24 horas|resposta por e-mail em até|Resposta em até 24/, path);
  }
  assert.match(read('src/components/9fit/AppSupport.tsx'), /sem prazo garantido de resposta/);
  assert.match(read('src/pages/Support.tsx'), /sem prazo garantido de resposta/);
});

test('entrada única: Staff e Ajustes apontam para /suporte, sem formulário duplicado', () => {
  for (const path of ['src/pages/9fit/Staff.tsx', 'src/pages/9fit/Settings.tsx']) {
    const text = read(path);
    assert.doesNotMatch(text, /AppSupport/, path);
    assert.match(text, /\/suporte/, path);
  }
  assert.match(read('src/pages/Support.tsx'), /entrada única/);
});

test('conversa vazia tem próximo passo que prepara sem enviar', () => {
  const text = read('src/components/9fit/AppSupport.tsx');
  assert.match(text, /Conversa vazia\?/);
  assert.match(text, /Nada é enviado agora/);
  assert.match(text, /setSubject\(label\)/);
});

test('Staff vazio aponta próximo passo em vez de beco sem saída', () => {
  const text = read('src/pages/9fit/Staff.tsx');
  assert.match(text, /Próximo passo: escolha outro serviço acima ou fale com o suporte/);
  assert.match(text, /fale com o suporte/);
});
