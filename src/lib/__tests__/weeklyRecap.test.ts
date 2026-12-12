import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { weeklyRecapFromReads } from "../../components/9fit/weeklyRecap";

describe("resumo semanal do Hub", () => {
  it("não transforma falha de treino, recorde ou score em zero", () => {
    const failedWorkouts = weeklyRecapFromReads(
      { ok: false, count: null },
      { ok: true, count: 1 },
      { ok: true, scores: [80] },
    );
    assert.equal(failedWorkouts.kind, "unread");

    const failedRecords = weeklyRecapFromReads(
      { ok: true, count: 2 },
      { ok: false, count: null },
      { ok: true, scores: [] },
    );
    assert.equal(failedRecords.kind, "unread");

    const failedScores = weeklyRecapFromReads(
      { ok: true, count: 2 },
      { ok: true, count: 0 },
      { ok: false, scores: null },
    );
    assert.equal(failedScores.kind, "unread");
  });

  it("confirma semana vazia só quando as três leituras voltam sem atividade", () => {
    const empty = weeklyRecapFromReads(
      { ok: true, count: 0 },
      { ok: true, count: 0 },
      { ok: true, scores: [] },
    );
    assert.equal(empty.kind, "empty");
  });

  it("mantém treino e recorde confirmados e não usa score nulo como zero", () => {
    const ready = weeklyRecapFromReads(
      { ok: true, count: 1 },
      { ok: true, count: 2 },
      { ok: true, scores: [80, null] },
    );
    assert.equal(ready.kind, "ready");
    if (ready.kind !== "ready") return;
    assert.equal(ready.card.title, "1 treino");
    assert.equal(ready.card.value, "80/100");
    assert.match(ready.card.subtitle, /1 treino concluído/);
    assert.match(ready.card.subtitle, /2 novos recordes/);
    assert.doesNotMatch(ready.card.subtitle, /0/);
  });

  it("não publica média quando a leitura de score voltou sem número", () => {
    const unread = weeklyRecapFromReads(
      { ok: true, count: 0 },
      { ok: true, count: 0 },
      { ok: true, scores: [null] },
    );
    assert.equal(unread.kind, "unread");
  });
});
