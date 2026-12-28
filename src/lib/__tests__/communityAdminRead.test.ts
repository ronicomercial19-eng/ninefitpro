import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { communityFeedAfterRead, communityFeedCopy } from "../communityAdminRead";

const post = { id: "p1", content: "Treino de hoje", created_at: "2026-12-28T12:00:00Z" };

describe("leitura da Comunidade no painel do professor", () => {
  it("antes da primeira resposta não confirma feed vazio", () => {
    const read = communityFeedAfterRead(null, true, null);
    const copy = communityFeedCopy(read, true);
    assert.equal(read.unread, true);
    assert.equal(copy.status, "Lendo o feed da comunidade…");
    assert.equal(copy.empty, null);
  });

  it("a primeira falha não diz que não há publicação", () => {
    const read = communityFeedAfterRead(null, true, null);
    const copy = communityFeedCopy(read, false);
    assert.equal(read.items, null);
    assert.equal(copy.empty, null);
    assert.match(copy.alert ?? "", /não significa que não há publicações/);
  });

  it("integração não configurada continua explícita e não vira catálogo vazio", () => {
    const read = communityFeedAfterRead(null, true, null);
    const copy = communityFeedCopy(
      read,
      false,
      "A integração da Comunidade ainda precisa ser configurada por um administrador. Não há feed confirmado nesta leitura.",
    );
    assert.equal(copy.empty, null);
    assert.match(copy.alert ?? "", /precisa ser configurada/);
  });

  it("feed vazio só depois da confirmação", () => {
    const read = communityFeedAfterRead(null, false, []);
    const copy = communityFeedCopy(read, false);
    assert.equal(read.unread, false);
    assert.equal(copy.empty, "Nenhuma publicação disponível.");
    assert.equal(copy.alert, null);
  });

  it("um refresh que falha mantém as publicações já lidas", () => {
    const read = communityFeedAfterRead([post], true, null);
    const copy = communityFeedCopy(read, false, "community_unavailable");
    assert.equal(read.stale, true);
    assert.deepEqual(read.items, [post]);
    assert.equal(copy.empty, null);
    assert.match(copy.alert ?? "", /última leitura confirmada/);
  });

  it("ausência já confirmada não vira falha de leitura quando o refresh falha", () => {
    const read = communityFeedAfterRead([], true, null);
    const copy = communityFeedCopy(read, false);
    assert.equal(read.stale, true);
    assert.equal(copy.empty, "Nenhuma publicação disponível.");
    assert.match(copy.alert ?? "", /última leitura confirmada/);
  });
});
