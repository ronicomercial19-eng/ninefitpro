import test from "node:test";
import assert from "node:assert/strict";
import {
  ASSINATURA_ROUTE,
  COMUNIDADE_ROUTE,
  LEGACY_ROUTE_REDIRECTS,
  NUTRICAO_ROUTE,
  canonicalRedirectTarget,
} from "../canonicalRoutes";
import { moduleRoute } from "../moduleRoute";

test("assinatura tem uma porta: as 4 rotas antigas caem em /9fit/planos", () => {
  for (const path of ["/9fit/primepass", "/9fit/prime", "/9fit/premium", "/9fit/billing"]) {
    assert.equal(canonicalRedirectTarget(path), ASSINATURA_ROUTE, path);
  }
  assert.equal(ASSINATURA_ROUTE, "/9fit/planos");
});

test("link velho preserva query e hash (?plan= continua valendo)", () => {
  assert.equal(
    canonicalRedirectTarget("/9fit/prime", "?plan=annual", "#plano-annual"),
    "/9fit/planos?plan=annual#plano-annual",
  );
});

test("nutrição tem uma porta: foods/kitchen caem na Dieta, na seção dos apps externos", () => {
  assert.equal(canonicalRedirectTarget("/9fit/foods"), `${NUTRICAO_ROUTE}#apps-alimentacao`);
  assert.equal(canonicalRedirectTarget("/9fit/kitchen"), `${NUTRICAO_ROUTE}#apps-alimentacao`);
});

test("comunidade tem uma porta: social cai no ranking e entrada cai no feed", () => {
  assert.equal(canonicalRedirectTarget("/9fit/social"), `${COMUNIDADE_ROUTE}#ranking`);
  assert.equal(canonicalRedirectTarget("/9fit/community/entrada"), COMUNIDADE_ROUTE);
});

test("rota canônica e rota comum não são redirecionadas", () => {
  for (const path of [ASSINATURA_ROUTE, NUTRICAO_ROUTE, COMUNIDADE_ROUTE, "/9fit/train", "/9fit/ron", "/9fit/mensagens"]) {
    assert.equal(canonicalRedirectTarget(path), null, path);
  }
});

test("nenhum redirect aponta para outra rota legada (sem cadeia)", () => {
  for (const [from, redirect] of Object.entries(LEGACY_ROUTE_REDIRECTS)) {
    assert.equal(LEGACY_ROUTE_REDIRECTS[redirect.to], undefined, `${from} -> ${redirect.to}`);
  }
});

test("entradas de módulo apontam para a rota canônica", () => {
  assert.equal(moduleRoute({ key: "primepass" }), ASSINATURA_ROUTE);
  assert.equal(moduleRoute({ key: "prime_pass" }), ASSINATURA_ROUTE);
  assert.equal(moduleRoute({ key: "foods" }), NUTRICAO_ROUTE);
  assert.equal(moduleRoute({ key: "kitchen" }), NUTRICAO_ROUTE);
  assert.equal(moduleRoute({ key: "community" }), COMUNIDADE_ROUTE);
  assert.equal(moduleRoute({ key: "comunidade" }), COMUNIDADE_ROUTE);
});
