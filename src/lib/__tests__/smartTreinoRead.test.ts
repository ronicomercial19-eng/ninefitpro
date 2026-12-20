import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { confirmedRead } from "../smartTreinoRead";

const drafts = [{ id: "d1", title: "A" }];

describe("leitura do SmartTreino no painel do professor", () => {
  it("enquanto a primeira leitura não volta, não confirma lista vazia", () => {
    assert.deepEqual(confirmedRead(undefined, true, false), { state: "loading" });
  });

  it("a primeira falha não vira janela vazia", () => {
    assert.deepEqual(confirmedRead(undefined, false, true), { state: "unread" });
  });

  it("lista vazia confirmada continua vazia", () => {
    assert.deepEqual(confirmedRead([], false, false), { state: "ready", value: [] });
  });

  it("um refresh que falha mantém a última lista confirmada", () => {
    assert.deepEqual(confirmedRead(drafts, false, true), { state: "stale", value: drafts });
  });

  it("leitura confirmada com itens permanece pronta", () => {
    assert.deepEqual(confirmedRead(drafts, false, false), { state: "ready", value: drafts });
  });
});
