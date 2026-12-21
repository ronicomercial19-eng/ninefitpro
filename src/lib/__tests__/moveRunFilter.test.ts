import test from "node:test";
import assert from "node:assert/strict";
import { createRunSpeedFilter, movePace } from "../moveMetrics";
import { projectRoute } from "../projectRoute";
import { guidedHistoryMetrics } from "../moveGuidedSession";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MoveRoutePreview } from "../../components/9fit/MoveRoutePreview";

const point = (meters: number) => ({ lat: 0, lng: meters / 111195 });

test("corrida exige janela e mediana, descarta o pico de 27,7 km/h a ±24 m", () => {
  const speed = createRunSpeedFilter();
  for (let i = 0; i < 7; i++) assert.equal(speed(point(2*i), i*1000, 24, 2), null);
  assert.equal(speed(point(14), 7000, 24, 27.7/3.6), 7.2);
  assert.equal(speed(point(21.7), 8000, 24, 2), null);
  assert.equal(speed(point(18), 9000, 31, 2), null);
  assert.equal(speed(point(20), 10000, 30, 2), 7.2);
  assert.equal(speed(point(80), 30000, 10, 2), null);
});

test("parado é diferente de dado ausente e pausa reinicia a janela", () => {
  const speed = createRunSpeedFilter();
  for (let i = 0; i < 7; i++) speed(point(0), i*1000, 5, 0);
  assert.equal(speed(point(0), 7000, 5, 0), 0);
  assert.equal(createRunSpeedFilter()(point(0), 8000, 5, 0), null);
  assert.equal(speed(point(0), 9000, null, 0), null);
});

test("rota sem mapa preserva totais e desenha trajetos verticais e horizontais", () => {
  const totals = "4,35 km · 34:32";
  const render = (path: ReturnType<typeof point>[]) => renderToStaticMarkup(
    createElement(MoveRoutePreview, { path, totals, url: "https://example.invalid/map" }));
  assert.match(render([point(0)]), /mapa indisponível agora · 4,35 km · 34:32/);
  assert.match(render([point(0), point(10)]), /polyline/);
  assert.equal(projectRoute([point(0), point(NaN)], 560, 260), null);
  assert.deepEqual(projectRoute([point(0), { lat: 1, lng: 0 }], 560, 260), [{x:280,y:260},{x:280,y:0}]);
  assert.equal(movePace(4.35 * 3600 / 2072), "7'56\"");
});

test("24:36/km não vira alvo automático e continua no volume", () => {
  const row = { distance_m: 1000, duration_seconds: 1476, recorded_at: "2026-12-01" };
  assert.deepEqual(guidedHistoryMetrics([row], Date.parse(row.recorded_at)), {
    comfortablePaceSecPerKm: null, weeklyKm: 0.25
  });
});
