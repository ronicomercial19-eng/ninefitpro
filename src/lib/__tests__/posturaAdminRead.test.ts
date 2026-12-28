import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { posturaHistoryEmpty, posturaHistoryView } from "../posturaAdminRead";

const scan = { id: "s1", status: "done" };

describe("leitura do Postura Pro no painel do professor", () => {
  it("sem aluno não diz que não há avaliação", () => {
    const view = posturaHistoryView({
      athleteId: null,
      confirmed: { athleteId: "a1", scans: [scan] },
      loading: false,
      failed: false,
    });
    assert.equal(view.state, "needs-student");
    assert.equal(view.scans.length, 0);
    assert.equal(posturaHistoryEmpty(view), false);
  });

  it("antes da primeira resposta não confirma histórico vazio", () => {
    const view = posturaHistoryView({
      athleteId: "a1",
      confirmed: null,
      loading: false,
      failed: false,
    });
    assert.equal(view.state, "loading");
    assert.equal(posturaHistoryEmpty(view), false);
  });

  it("a primeira falha não vira nenhuma avaliação", () => {
    const view = posturaHistoryView({
      athleteId: "a1",
      confirmed: null,
      loading: false,
      failed: true,
    });
    assert.equal(view.state, "unread");
    assert.equal(posturaHistoryEmpty(view), false);
  });

  it("histórico vazio só depois da confirmação", () => {
    const view = posturaHistoryView({
      athleteId: "a1",
      confirmed: { athleteId: "a1", scans: [] },
      loading: false,
      failed: false,
    });
    assert.equal(view.state, "ready");
    assert.equal(posturaHistoryEmpty(view), true);
  });

  it("um refresh que falha mantém as avaliações do mesmo aluno", () => {
    const view = posturaHistoryView({
      athleteId: "a1",
      confirmed: { athleteId: "a1", scans: [scan] },
      loading: false,
      failed: true,
    });
    assert.equal(view.state, "stale");
    assert.deepEqual(view.scans, [scan]);
    assert.equal(posturaHistoryEmpty(view), false);
  });

  it("trocar de aluno não mostra a avaliação de outra pessoa enquanto a nova leitura falha", () => {
    const view = posturaHistoryView({
      athleteId: "a2",
      confirmed: { athleteId: "a1", scans: [scan] },
      loading: false,
      failed: true,
    });
    assert.equal(view.state, "unread");
    assert.equal(view.scans.length, 0);
  });
});
