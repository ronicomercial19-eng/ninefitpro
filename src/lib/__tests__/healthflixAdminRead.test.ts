import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  healthflixAdminAfterRead,
  healthflixAdminCopy,
  type HealthFlixAdminSnapshot,
} from "../healthflixAdminRead";

const video = { external_id: "aula-1" };
const ready: HealthFlixAdminSnapshot<typeof video> = {
  items: [video],
  hiddenItems: [],
  externalAvailable: true,
};
const emptyReady: HealthFlixAdminSnapshot<typeof video> = {
  items: [],
  hiddenItems: [],
  externalAvailable: true,
};
const providerDown: HealthFlixAdminSnapshot<typeof video> = {
  items: [],
  hiddenItems: [],
  externalAvailable: false,
};

describe("leitura do HealthFlix no painel do professor", () => {
  it("não trata a primeira falha como catálogo vazio", () => {
    const read = healthflixAdminAfterRead(null, true, emptyReady);
    const copy = healthflixAdminCopy(read, false);
    assert.equal(read.unread, true);
    assert.equal(read.snapshot, null);
    assert.equal(copy.empty, null);
    assert.equal(copy.status, "Leitura do catálogo não confirmada.");
    assert.match(copy.alert ?? "", /não significa que o catálogo está vazio/);
    assert.equal(copy.status.includes("0"), false);
  });

  it("enquanto a primeira leitura não volta, não diz que não há vídeo", () => {
    const read = healthflixAdminAfterRead(null, true, null);
    const copy = healthflixAdminCopy(read, true);
    assert.equal(copy.status, "Lendo o catálogo HealthFlix…");
    assert.equal(copy.empty, null);
    assert.equal(copy.alert, null);
  });

  it("confirma catálogo vazio só depois da leitura com o provedor disponível", () => {
    const read = healthflixAdminAfterRead(null, false, emptyReady);
    const copy = healthflixAdminCopy(read, false);
    assert.equal(read.unread, false);
    assert.equal(copy.status, "0 conteúdos disponíveis · 0 ocultos");
    assert.equal(copy.empty, "Nenhum vídeo disponível no catálogo.");
  });

  it("provedor indisponível sem itens locais não vira nenhum vídeo", () => {
    const read = healthflixAdminAfterRead(null, false, providerDown);
    const copy = healthflixAdminCopy(read, false);
    assert.equal(copy.empty, null);
    assert.match(copy.status, /não confirma que não há vídeos/);
    assert.equal(copy.reconnect, true);
    assert.equal(copy.status.includes("0 conteúdos"), false);
  });

  it("um refresh que falha mantém a última leitura confirmada", () => {
    const read = healthflixAdminAfterRead(ready, true, providerDown);
    const copy = healthflixAdminCopy(read, false);
    assert.equal(read.stale, true);
    assert.equal(read.unread, false);
    assert.equal(read.snapshot?.items.length, 1);
    assert.equal(read.snapshot?.externalAvailable, true);
    assert.equal(copy.empty, null);
    assert.equal(copy.status, "1 conteúdos disponíveis · 0 ocultos");
    assert.match(copy.alert ?? "", /última leitura confirmada continua na tela/);
  });
});
