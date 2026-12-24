import test from "node:test";
import assert from "node:assert/strict";
import { parseConfiguredHosts, safeExternalAppUrl } from "../externalApps";

// Fio único do ecossistema: a URL do banco (api_connectors.iframe_url)
// só abre se passar na allowlist. Sem URL aprovada, destino null e a
// tela mostra o estado honesto — nunca iframe arbitrário.

test("própria loja e hosts conhecidos do banco são aceitos", () => {
  assert.equal(safeExternalAppUrl("https://ninefit.lovable.app/"), "https://ninefit.lovable.app/");
  assert.equal(
    safeExternalAppUrl("https://stevent.lovable.app/fitpro-staff"),
    "https://stevent.lovable.app/fitpro-staff",
  );
  assert.equal(safeExternalAppUrl("https://smartreino.lovable.app"), "https://smartreino.lovable.app/");
  assert.equal(safeExternalAppUrl("https://healthflixnine.lovable.app"), "https://healthflixnine.lovable.app/");
});

test("host desconhecido, sufixo disfarçado e esquema inseguro são recusados", () => {
  assert.equal(safeExternalAppUrl("https://app-desconhecido.example.com"), null);
  assert.equal(safeExternalAppUrl("https://ninefit.lovable.app.evil.com"), null);
  assert.equal(safeExternalAppUrl("https://evilninefit.lovable.app"), null);
  assert.equal(safeExternalAppUrl("http://ninefit.lovable.app"), null);
  assert.equal(safeExternalAppUrl("//ninefit.lovable.app"), null);
  assert.equal(safeExternalAppUrl("javascript:alert(1)"), null);
  assert.equal(safeExternalAppUrl("data:text/html,oi"), null);
  assert.equal(safeExternalAppUrl("https://usuario:senha@ninefit.lovable.app"), null);
  assert.equal(safeExternalAppUrl("https://ninefit.lovable.app:8443"), null);
  assert.equal(safeExternalAppUrl(""), null);
  assert.equal(safeExternalAppUrl(null), null);
  assert.equal(safeExternalAppUrl(undefined), null);
  assert.equal(safeExternalAppUrl("não é url"), null);
});

test("credencial na query e fragmento nunca atravessam para o iframe", () => {
  const url = safeExternalAppUrl(
    "https://ninefit.lovable.app/loja?origem=hub&access_token=abc&api_key=xyz#secao",
  );
  assert.equal(url, "https://ninefit.lovable.app/loja?origem=hub");
});

test("host configurável entra só como hostname puro", () => {
  assert.deepEqual(parseConfiguredHosts("App.Exemplo.com, outro.exemplo.com"), [
    "app.exemplo.com",
    "outro.exemplo.com",
  ]);
  assert.deepEqual(
    parseConfiguredHosts("https://app.exemplo.com, *.exemplo.com, localhost, app.exemplo.com:8443, /caminho, "),
    [],
  );
  assert.deepEqual(parseConfiguredHosts(""), []);
  assert.deepEqual(parseConfiguredHosts(undefined), []);

  assert.equal(safeExternalAppUrl("https://app.exemplo.com/modulo"), null);
  assert.equal(
    safeExternalAppUrl("https://app.exemplo.com/modulo", ["app.exemplo.com"]),
    "https://app.exemplo.com/modulo",
  );
  // Configuração inválida não aprova nada.
  assert.equal(safeExternalAppUrl("https://app.exemplo.com/modulo", ["*.exemplo.com"]), null);
  assert.equal(safeExternalAppUrl("http://app.exemplo.com/modulo", ["app.exemplo.com"]), null);
});
