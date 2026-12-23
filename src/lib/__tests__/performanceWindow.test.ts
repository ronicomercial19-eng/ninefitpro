import test from "node:test";
import assert from "node:assert/strict";
import {
  HEALTHFLIX_GRID_PAGE,
  HEALTHFLIX_ROW_PAGE,
  NOTIFICATION_PAGE,
  coverSources,
  hasMore,
  imageAttrs,
  neighborRoutes,
  nextVisible,
  shouldPrefetch,
  windowLabel,
  windowSlice,
} from "../performanceWindow";

test("5.7 notificações: 50 buscadas renderizam 20 por vez, sem passar do total", () => {
  const items = Array.from({ length: 50 }, (_, i) => i);
  assert.equal(windowSlice(items, NOTIFICATION_PAGE).length, 20);
  const second = nextVisible(items.length, NOTIFICATION_PAGE, NOTIFICATION_PAGE);
  assert.equal(second, 40);
  assert.equal(windowSlice(items, second).length, 40);
  const third = nextVisible(items.length, second, NOTIFICATION_PAGE);
  assert.equal(third, 50);
  assert.equal(hasMore(items.length, third), false);
  assert.equal(windowLabel(50, 20), "Mostrando 20 de 50");
  assert.equal(windowLabel(50, 50), null);
  assert.equal(windowSlice(items, 999).length, 50);
  assert.equal(windowSlice([], NOTIFICATION_PAGE).length, 0);
});

test("5.7 HealthFlix: fileira monta 8, grade mantém contrato de 24", () => {
  const row = Array.from({ length: 30 }, (_, i) => i);
  assert.equal(windowSlice(row, HEALTHFLIX_ROW_PAGE).length, 8);
  assert.equal(nextVisible(row.length, HEALTHFLIX_ROW_PAGE, HEALTHFLIX_ROW_PAGE), 16);
  assert.equal(HEALTHFLIX_GRID_PAGE, 24);
});

test("5.7 imagem: card não baixa HD primeiro; hero sim; tamanho declarado por slot", () => {
  const item = {
    cover_hd_url: "https://cdn.test/hd.jpg",
    cover_16x9_url: "https://cdn.test/16x9.jpg",
    cover_url: "https://cdn.test/cover.jpg",
    thumbnail: "https://cdn.test/thumb.jpg",
  };
  assert.equal(coverSources(item, "hero")[0], item.cover_hd_url);
  assert.equal(coverSources(item, "card")[0], item.cover_16x9_url);
  assert.equal(coverSources(item, "card").at(-1), item.cover_hd_url);
  assert.equal(coverSources(item, "thumb")[0], item.thumbnail);
  assert.deepEqual(coverSources({ cover_url: "a", thumbnail: "a" }, "card"), ["a"]);
  assert.deepEqual(coverSources({}, "card"), []);

  const hero = imageAttrs("hero");
  assert.equal(hero.loading, "eager");
  assert.ok(hero.width > 0 && hero.height > 0 && hero.sizes);
  for (const slot of ["card", "rail", "thumb"] as const) {
    const attrs = imageAttrs(slot);
    assert.equal(attrs.loading, "lazy");
    assert.equal(attrs.decoding, "async");
    assert.ok(attrs.width > 0 && attrs.height > 0 && attrs.sizes);
  }
});

test("5.8 vizinhas: navegação inferior pré-carrega os lados e destinos do Hub", () => {
  assert.deepEqual(neighborRoutes("/9fit/os"), ["/9fit/train"]);
  assert.ok(neighborRoutes("/9fit/train").includes("/9fit/os"));
  assert.ok(neighborRoutes("/9fit/train").includes("/9fit/hub"));
  const hub = neighborRoutes("/9fit/hub/");
  for (const route of ["/9fit/train", "/9fit/profile", "/9fit/notificacoes", "/9fit/healthflix", "/9fit/modules"]) {
    assert.ok(hub.includes(route), route);
  }
  assert.equal(hub.includes("/9fit/hub"), false);
  assert.deepEqual(neighborRoutes("/9fit/ron"), []);
  assert.deepEqual(neighborRoutes("/9fit/hub?x=1"), hub);
});

test("5.8 prefetch desliga em economia de dados, 2G e offline", () => {
  assert.equal(shouldPrefetch({}), true);
  assert.equal(shouldPrefetch({ effectiveType: "4g", online: true }), true);
  assert.equal(shouldPrefetch({ saveData: true }), false);
  assert.equal(shouldPrefetch({ effectiveType: "2g" }), false);
  assert.equal(shouldPrefetch({ effectiveType: "slow-2g" }), false);
  assert.equal(shouldPrefetch({ online: false }), false);
});
