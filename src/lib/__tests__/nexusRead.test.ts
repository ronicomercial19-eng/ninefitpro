import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  connectorListCopy,
  eventListCopy,
  nexusAfterRead,
  nexusCards,
  type ConfirmedNexus,
  type NexusConnector,
  type NexusEvent,
} from "../nexusRead";

const connector: NexusConnector = {
  key: "smart_treino",
  provider: "SmartTreino",
  status: "active",
  endpoint: "https://smart.example",
  updated_at: "2026-12-01T00:00:00Z",
};
const pending: NexusConnector = {
  ...connector,
  key: "community",
  provider: "Comunidade",
  status: "inactive",
  endpoint: null,
};
const event: NexusEvent = {
  event_type: "workout.generate_requested",
  source: "core",
  created_at: "2026-12-01T00:00:00Z",
};

describe("leitura do Nexus no painel do professor", () => {
  it("não trata a primeira falha como zero conectores nem como pendência resolvida", () => {
    const read = nexusAfterRead(null, true, [connector], [event]);
    assert.equal(read.unread, true);
    assert.equal(read.stale, false);
    assert.equal(read.confirmed, null);
    assert.deepEqual(read.connectors, []);
    assert.deepEqual(read.events, []);
    const cards = nexusCards(read, false);
    assert.equal(cards.find((card) => card.key === "configured")?.detail, "Leitura não confirmada");
    assert.equal(cards.find((card) => card.key === "pending")?.tone, "unknown");
    assert.equal(cards.find((card) => card.key === "registry")?.detail, "Leitura não confirmada");
    assert.equal(connectorListCopy(read, false), "Leitura dos conectores não confirmada.");
    assert.equal(eventListCopy(read, false), "Leitura dos eventos não confirmada.");
  });

  it("enquanto a primeira leitura não volta, o card de pendentes não fica online", () => {
    const read = nexusAfterRead(null, true, [], []);
    const cards = nexusCards(read, true);
    assert.equal(cards.every((card) => card.key === "predictive" || card.tone === "unknown"), true);
    assert.equal(cards.find((card) => card.key === "pending")?.detail, "Consultando…");
    assert.equal(connectorListCopy(read, true), "Consultando conectores…");
    assert.notEqual(eventListCopy(read, true), "Nenhum evento registrado ainda.");
  });

  it("confirma zero só depois da leitura, e zero conectores não é pendência resolvida", () => {
    const read = nexusAfterRead(null, false, [], []);
    assert.equal(read.unread, false);
    assert.equal(connectorListCopy(read, false), "Nenhum conector cadastrado.");
    assert.equal(eventListCopy(read, false), "Nenhum evento registrado ainda.");
    const pendingCard = nexusCards(read, false).find((card) => card.key === "pending");
    assert.equal(pendingCard?.detail, "0 aguardando configuração");
    assert.equal(pendingCard?.tone, "attention");
  });

  it("com conectores lidos, pendência zero fica online e conector inativo não", () => {
    const onlyActive = nexusCards(nexusAfterRead(null, false, [connector], [event]), false);
    assert.equal(onlyActive.find((card) => card.key === "pending")?.tone, "online");
    assert.equal(onlyActive.find((card) => card.key === "configured")?.detail, "1/1 configurados");
    const mixed = nexusCards(nexusAfterRead(null, false, [connector, pending], []), false);
    assert.equal(mixed.find((card) => card.key === "pending")?.tone, "attention");
    assert.equal(mixed.find((card) => card.key === "registry")?.tone, "attention");
    assert.equal(mixed.find((card) => card.key === "predictive")?.detail, "sem endpoint externo ainda");
  });

  it("um refresh que falha mantém a última leitura confirmada", () => {
    const previous: ConfirmedNexus = { connectors: [connector, pending], events: [event] };
    const read = nexusAfterRead(previous, true, [], []);
    assert.equal(read.stale, true);
    assert.equal(read.unread, false);
    assert.equal(read.connectors.length, 2);
    assert.equal(read.events.length, 1);
    assert.equal(nexusCards(read, false).find((card) => card.key === "configured")?.detail, "1/2 configurados");
    assert.equal(connectorListCopy(read, false), null);
  });
});
