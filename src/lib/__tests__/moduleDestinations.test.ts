import test from "node:test";
import assert from "node:assert/strict";
import { moduleRoute } from "../moduleRoute";
import { safeExternalAppUrl } from "../externalApps";
import { EVENTS_URL, ACADEMY_URL, COMMUNITY_URL, STORE_URL, STORE_CLOTHING_URL } from "../moduleUrls";
import { EMBEDDED_APPS } from "../../data/ecosystemApps";

test("Eventos e Academy usam rotas do aluno", () => {
  assert.equal(moduleRoute({ key: "events" }), "/9fit/events");
  assert.equal(moduleRoute({ key: "eventos" }), "/9fit/events");
  for (const key of ["academy", "academia"]) assert.equal(moduleRoute({ key }), "/9fit/academy");
});
test("Destinos oficiais são aceitos sem credenciais", () => {
  for (const url of [EVENTS_URL, ACADEMY_URL, COMMUNITY_URL]) {
    assert.equal(safeExternalAppUrl(url), url + "/");
    assert.equal(safeExternalAppUrl(url + "/?access_token=x#secret"), url + "/");
  }
  assert.equal(safeExternalAppUrl("https://eventosnine.lovable.app.evil.com"), null);
});

test("Nexus do aluno não incorpora a área administrativa", () => {
  assert.equal(moduleRoute({ key: "nexus", cta_route: "/app/nexus" }), "/9fit/nexus");
});

test("SmartTreino abre ajustes mesmo com destino antigo do catálogo", () => {
  for (const key of ["smarttreino", "smart_treino", "ajuste_treino"]) {
    assert.equal(moduleRoute({ key, cta_route: "/9fit/train" }), "/9fit/ajuste-treino");
  }
  assert.equal(moduleRoute({ key: "train" }), "/9fit/train");
});

test("Store aponta pra loja viva e allowlist aceita as duas vitrines", () => {
  assert.equal(EMBEDDED_APPS.store.url, STORE_URL);
  assert.match(EMBEDDED_APPS.store.allow ?? "", /payment/);
  for (const url of [STORE_URL, STORE_CLOTHING_URL]) {
    assert.equal(safeExternalAppUrl(url), url + "/");
  }
  assert.equal(safeExternalAppUrl("https://ninefit.lovable.app.evil.com"), null);
  assert.equal(safeExternalAppUrl("https://ninetracker.lovable.app.evil.com"), null);
});
