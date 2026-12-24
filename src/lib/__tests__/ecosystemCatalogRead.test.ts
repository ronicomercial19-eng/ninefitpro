import { canonicalCatalogKey } from "../../components/9fit/ecosystemCatalogRead";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  cardStatusCopy,
  catalogAfterRead,
  configuredCountLabel,
  hologramStatusCopy,
  mergeCatalogModules,
  moduleActionCopy,
  moduleStateCopy,
  type ConfirmedCatalog,
} from "../../components/9fit/ecosystemCatalogRead";

const readyStatus = { smarttreino: "native" as const, store: "configured" as const };
const readyIframe = { store: "https://loja.example" };

describe("leitura do catálogo do ecossistema", () => {
  it("não trata a primeira falha como módulo desligado ou sem conteúdo", () => {
    const read = catalogAfterRead(
      null,
      "all",
      true,
      [{ key: "smarttreino" }, { key: "store" }],
      readyStatus,
      readyIframe,
    );
    assert.equal(read.unread, true);
    assert.equal(read.stale, false);
    assert.equal(read.confirmed, null);
    assert.deepEqual(read.items, [{ key: "smarttreino" }, { key: "store" }]);
    assert.deepEqual(read.statusByKey, {});
    assert.equal(hologramStatusCopy("smarttreino", undefined, true), "Leitura do módulo não confirmada");
    assert.equal(cardStatusCopy("store", undefined, true), "Leitura do módulo não confirmada");
    assert.equal(configuredCountLabel(0, 2, true), "CATÁLOGO AINDA NÃO CONFIRMADO");
  });

  it("confirma nativo, externo e ausência só depois da leitura", () => {
    const read = catalogAfterRead(null, "all", false, [{ key: "ron" }], { ron: "not_configured" }, {});
    assert.equal(read.unread, false);
    assert.equal(read.statusByKey.ron, "not_configured");
    assert.match(hologramStatusCopy("ron", "not_configured", false), /Integração não confirmada/);
    assert.match(hologramStatusCopy("staff", "native", false), /Profissionais e agendamento/);
    assert.match(cardStatusCopy("smarttreino", "native", false), /ajuste do treino prescrito/);
    assert.match(cardStatusCopy("foods", "native", false), /9Foods externo sem login automático/);
    assert.equal(configuredCountLabel(1, 3, false), "1 DE 3 DESTINOS CONFIGURADOS");
  });

  it("mantém o catálogo já confirmado quando o refresh falha", () => {
    const confirmed = catalogAfterRead(
      null,
      "all",
      false,
      [{ key: "smarttreino" }],
      readyStatus,
      readyIframe,
    ).confirmed as ConfirmedCatalog<{ key: string }>;
    const stale = catalogAfterRead(confirmed, "all", true, [], { smarttreino: "not_configured" }, {});
    assert.equal(stale.stale, true);
    assert.equal(stale.unread, false);
    assert.deepEqual(stale.items, [{ key: "smarttreino" }]);
    assert.equal(stale.statusByKey.smarttreino, "native");
    assert.equal(stale.iframeByKey.store, "https://loja.example");
    assert.equal(stale.confirmed, confirmed);
    assert.match(hologramStatusCopy("smarttreino", stale.statusByKey.smarttreino, false), /Ativo no app/);
  });

  it("não reaproveita o catálogo de outra categoria", () => {
    const confirmed = catalogAfterRead(
      null,
      "all",
      false,
      [{ key: "smarttreino" }],
      readyStatus,
      readyIframe,
    ).confirmed;
    const other = catalogAfterRead(confirmed, "NUTRIÇÃO", true, [{ key: "foods" }], {}, {});
    assert.equal(other.unread, true);
    assert.equal(other.stale, false);
    assert.equal(other.confirmed, null);
    assert.deepEqual(other.statusByKey, {});
  });
});

it("agrupa variantes de SmartTreino sem mesclar o periodizador", () => {
  const keys = ["smarttreino", "Smart_Treino", "smart-treino", "ajuste_treino", "Ajuste Treino", "smart_periodizer"].map(canonicalCatalogKey);
  assert.deepEqual([...new Set(keys)], ["smarttreino", "smart_periodizer"]);
});

describe("Hub nome → estado → ação, sem duplicado (3.8/4.7)", () => {
  it("estado honesto dos duplicados, sem inventar benefício do Prime Pass", () => {
    assert.match(moduleStateCopy("prime_pass", "native", false), /sem benefício extra/);
    assert.match(moduleStateCopy("store", "native", false), /Loja oficial dentro do app/);
    assert.match(moduleStateCopy("nexus", "native", false), /Mesmo Sync do Início e do Hub/);
    assert.match(moduleStateCopy("events", "configured", false), /Agenda oficial fora do app/);
    assert.equal(moduleStateCopy("habitflow", undefined, true), "Leitura do módulo não confirmada");
    assert.match(moduleStateCopy("zap", "not_configured", false), /destino ainda não liberado/);
  });

  it("ação específica por módulo, inclusive alias e desconhecido", () => {
    assert.equal(moduleActionCopy("primepass"), "Ver plano e acesso");
    assert.equal(moduleActionCopy("9zap"), "Abrir mensagens");
    assert.equal(moduleActionCopy("modulo_novo"), "Abrir módulo");
  });

  it("merge dedupe aliases e cópia canônica vence a do banco", () => {
    const canonical = [
      { key: "prime_pass", name: "Assinatura do app", description: "honesta", display_order: 30, hero_image: null, connector_key: null },
      { key: "progress", name: "Minha evolução", description: "histórico", display_order: 60, hero_image: null, connector_key: null },
    ];
    const merged = mergeCatalogModules(canonical, [
      { key: "primepass", name: "Prime Pass VIP", description: "promessa antiga", display_order: 1, hero_image: "img.png", connector_key: "prime" },
      { key: "progresso", name: "Progresso", description: "cópia", display_order: 2, hero_image: null, connector_key: null },
      { key: "novo_modulo", name: "Novo", description: "novo", display_order: 200, hero_image: null, connector_key: null },
    ]);
    assert.deepEqual(merged.map((m) => m.key), ["prime_pass", "progress", "novo_modulo"]);
    assert.equal(merged[0].name, "Assinatura do app");
    assert.equal(merged[0].description, "honesta");
    assert.equal(merged[0].hero_image, "img.png");
  });
});
