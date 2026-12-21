import test from "node:test";
import assert from "node:assert/strict";
import { answerSuffix } from "../readinessAnswer";

test("a escala mostra apenas notas válidas e não inventa nota ausente", () => {
  for (const value of [undefined, null, NaN, 0, 1.5, 6, "undefined"]) {
    assert.equal(answerSuffix(value), "");
  }
  assert.equal(answerSuffix(1), " (1/5)");
  assert.equal(answerSuffix(5), " (5/5)");
});
