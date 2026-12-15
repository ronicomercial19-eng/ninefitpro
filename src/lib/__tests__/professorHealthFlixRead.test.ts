import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  professorHealthFlixAfterRead,
  professorHealthFlixEmptyCopy,
  professorHealthFlixStatus,
  type LocalLibraryRow,
  type ProfessorHealthFlixSnapshot,
} from "../professorHealthFlixRead";

const remote = [{ id: "remote", external_id: "remote", title: "Aula externa" }];
const local: LocalLibraryRow = {
  id: "local-1",
  external_id: "manual-1",
  name: "Publicação do professor",
  player_url: "https://example.com/a",
  payload: { fitpro_override: true },
};

describe("HealthFlix no painel do professor", () => {
  it("não trata a primeira falha da API como catálogo vazio", () => {
    const read = professorHealthFlixAfterRead(null, {
      externalFailed: true,
      localFailed: true,
      remoteItems: [],
      localRows: [],
    });
    assert.equal(read.unread, true);
    assert.equal(read.snapshot, null);
    assert.equal(professorHealthFlixStatus(read, false), "Leitura do catálogo não confirmada.");
    assert.equal(professorHealthFlixStatus(read, true), "Consultando o catálogo HealthFlix…");
    assert.equal(professorHealthFlixEmptyCopy(read), null);
    assert.equal(professorHealthFlixStatus(read, false).includes("0"), false);
  });

  it("com a API fora e publicações locais lidas, não diz que o catálogo está vazio", () => {
    const read = professorHealthFlixAfterRead(null, {
      externalFailed: true,
      localFailed: false,
      remoteItems: [],
      localRows: [local],
    });
    assert.equal(read.unread, false);
    assert.equal(read.snapshot?.externalAvailable, false);
    assert.equal(read.snapshot?.localCount, 1);
    assert.deepEqual(
      read.snapshot?.items.map((item) => item.title),
      ["Publicação do professor"],
    );
    const status = professorHealthFlixStatus(read, false);
    assert.match(status, /Catálogo externo indisponível/);
    assert.match(status, /não substitui a HealthFlix/);
    assert.equal(status.includes("0 "), false);
    assert.equal(professorHealthFlixEmptyCopy(read), null);
  });

  it("API fora e nenhuma publicação local não vira 'nenhum vídeo no catálogo'", () => {
    const read = professorHealthFlixAfterRead(null, {
      externalFailed: true,
      localFailed: false,
      remoteItems: [],
      localRows: [],
    });
    assert.equal(
      professorHealthFlixStatus(read, false),
      "Catálogo externo indisponível. Nenhuma publicação local.",
    );
    assert.equal(professorHealthFlixEmptyCopy(read), null);
  });

  it("só confirma catálogo vazio quando a API e as publicações locais voltaram vazias", () => {
    const read = professorHealthFlixAfterRead(null, {
      externalFailed: false,
      localFailed: false,
      remoteItems: [],
      localRows: [],
    });
    assert.equal(read.snapshot?.externalAvailable, true);
    assert.equal(professorHealthFlixEmptyCopy(read), "Nenhum vídeo disponível no catálogo.");
    assert.equal(professorHealthFlixStatus(read, false), "0 conteúdos disponíveis · 0 ocultos");
  });

  it("não mostra a lista externa como final se as publicações locais não foram lidas", () => {
    const read = professorHealthFlixAfterRead(null, {
      externalFailed: false,
      localFailed: true,
      remoteItems: remote,
      localRows: [],
    });
    assert.equal(read.unread, true);
    assert.equal(read.snapshot, null);
  });

  it("um refresh que falha mantém a última leitura confirmada", () => {
    const confirmed = professorHealthFlixAfterRead(null, {
      externalFailed: false,
      localFailed: false,
      remoteItems: remote,
      localRows: [local],
    });
    const read = professorHealthFlixAfterRead(confirmed.confirmed, {
      externalFailed: true,
      localFailed: false,
      remoteItems: [],
      localRows: [],
    });
    assert.equal(read.stale, true);
    assert.equal(read.snapshot?.externalAvailable, true);
    assert.deepEqual(
      read.snapshot?.items.map((item) => item.title),
      ["Aula externa", "Publicação do professor"],
    );
    assert.equal(professorHealthFlixEmptyCopy(read), null);
  });

  it("oculta o item confirmado quando a publicação local pede isso", () => {
    const hidden: LocalLibraryRow = {
      id: "hide-1",
      external_id: "remote",
      name: "Oculto",
      payload: { fitpro_override: true, fitpro_hidden: true },
    };
    const read = professorHealthFlixAfterRead(null, {
      externalFailed: false,
      localFailed: false,
      remoteItems: remote,
      localRows: [hidden],
    });
    const snapshot = read.snapshot as ProfessorHealthFlixSnapshot;
    assert.equal(snapshot.items.length, 0);
    assert.equal(snapshot.hiddenItems.length, 1);
    assert.equal(professorHealthFlixEmptyCopy(read), "Nenhum vídeo disponível no catálogo.");
  });
});
