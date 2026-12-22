import test from "node:test";
import assert from "node:assert/strict";
import { assessmentPeriod } from "../assessmentPeriod";
import { imc } from "../guidedAssessment";

test("período inclui hoje em São Paulo e exclui os dias fora do intervalo", () => {
  const now = new Date("2026-03-01T02:59:00Z");
  for (const days of [7, 30, 90]) {
    const inside = assessmentPeriod(days, now);
    assert.ok(!inside("2026-03-01"));
    assert.ok(inside("2026-02-28"));
    const dates = Array.from({length:100},(_,i) =>
      new Date(Date.UTC(2026, 1, 28-i)).toISOString().slice(0,10));
    assert.equal(dates.filter(inside).length, days);
    assert.ok(inside(dates[days-1]));
    assert.ok(!inside(dates[days]));
  }
  assert.ok(assessmentPeriod(0,now)("2020-01-01"));
});
test("IMC da evolução admite metros e centímetros e não calcula com altura inválida", () => {
  assert.equal(imc(65,174),21.5);
  assert.equal(imc(65,1.74),21.5);
  assert.equal(imc(65,0),null);
  assert.equal(imc(null,174),null);
});
