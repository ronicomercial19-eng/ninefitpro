import test from "node:test";
import assert from "node:assert/strict";
import {
  adsRevokedKey,
  clearAdsRevokedLocally,
  isAdsRevokedLocally,
  markAdsRevokedLocally,
  readScopedItem,
  scopedStorageKey,
  writeScopedItem,
  type KeyValueStore,
} from "../userScopedStorage";
import {
  ENTRY_INTENT_TTL_MS,
  readEntry,
  readPlan,
  rememberEntry,
  rememberPlan,
} from "../customerEntry";

function fakeStore(seed: Record<string, string> = {}): KeyValueStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(seed));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: (key) => { data.delete(key); },
  };
}

test("trocar de conta não vaza estado: cada dono lê só a própria chave", () => {
  const store = fakeStore();
  writeScopedItem(store, "9fit:meu-app-onboarding", "user-a", '["inicio-sync"]');
  assert.equal(readScopedItem(store, "9fit:meu-app-onboarding", "user-a"), '["inicio-sync"]');
  assert.equal(readScopedItem(store, "9fit:meu-app-onboarding", "user-b"), null);
  writeScopedItem(store, "9fit:meu-app-onboarding", "user-b", '["hub"]');
  assert.equal(readScopedItem(store, "9fit:meu-app-onboarding", "user-a"), '["inicio-sync"]');
  assert.equal(readScopedItem(store, "9fit:meu-app-onboarding", "user-b"), '["hub"]');
});

test("sem dono identificado nada pessoal é lido nem gravado", () => {
  const store = fakeStore({ "9fit_weekly_recap_shown": "2026-W52" });
  for (const owner of [null, undefined, "", "   "]) {
    assert.equal(scopedStorageKey("9fit_weekly_recap_shown", owner), null);
    assert.equal(readScopedItem(store, "9fit_weekly_recap_shown", owner), null);
    assert.equal(writeScopedItem(store, "9fit_weekly_recap_shown", owner, "2026-W52"), false);
  }
  assert.deepEqual([...store.data.keys()], ["9fit_weekly_recap_shown"]);
});

test("legado sem dono não é adotado nem apagado (migração segura)", () => {
  const store = fakeStore({
    "9fit:meu-app-onboarding": '["inicio-sync","hub"]',
    "9fit:ads-revoked": "123456789",
  });
  // A conta atual não herda o legado de dono desconhecido…
  assert.equal(readScopedItem(store, "9fit:meu-app-onboarding", "user-a"), null);
  assert.equal(isAdsRevokedLocally(store, "user-a"), false);
  // …e o legado continua intacto: nada aqui apaga dado alheio.
  assert.equal(store.data.get("9fit:meu-app-onboarding"), '["inicio-sync","hub"]');
  assert.equal(store.data.get("9fit:ads-revoked"), "123456789");
});

test("ads-revoked é veto local da própria conta e aceitar limpa", () => {
  const store = fakeStore();
  assert.equal(isAdsRevokedLocally(store, "user-a"), false);
  markAdsRevokedLocally(store, "user-a", 1_700_000_000_000);
  assert.equal(adsRevokedKey("user-a"), "9fit:ads-revoked:user-a");
  assert.equal(isAdsRevokedLocally(store, "user-a"), true);
  // Outra conta no mesmo aparelho não é bloqueada pela retirada alheia.
  assert.equal(isAdsRevokedLocally(store, "user-b"), false);
  clearAdsRevokedLocally(store, "user-a");
  assert.equal(isAdsRevokedLocally(store, "user-a"), false);
  // Valor inválido não vira veto eterno.
  store.setItem("9fit:ads-revoked:user-a", "lixo");
  assert.equal(isAdsRevokedLocally(store, "user-a"), false);
});

test("intenção pré-login expira 24h do primeiro registro, sem renovar ao reler", () => {
  const store = fakeStore();
  const t0 = 1_700_000_000_000;
  rememberEntry(store, "purchase", t0);
  // Revisitar a entrada 23h depois não empurra o prazo.
  rememberEntry(store, "purchase", t0 + 23 * 60 * 60 * 1000);
  assert.equal(readEntry(store, t0 + ENTRY_INTENT_TTL_MS - 1), "purchase");
  assert.equal(readEntry(store, t0 + ENTRY_INTENT_TTL_MS + 1), null);
  // Vencida é apagada na leitura, não fica guardada no aparelho.
  assert.equal(store.data.has("9fit:entry-intent:v1"), false);
});

test("trocar a intenção reinicia o relógio; plano segue a mesma regra", () => {
  const store = fakeStore();
  const t0 = 1_700_000_000_000;
  rememberEntry(store, "start", t0);
  rememberEntry(store, "purchase", t0 + 20 * 60 * 60 * 1000);
  assert.equal(readEntry(store, t0 + 20 * 60 * 60 * 1000 + ENTRY_INTENT_TTL_MS - 1), "purchase");

  rememberPlan(store, "annual", t0);
  rememberPlan(store, "annual", t0 + 23 * 60 * 60 * 1000);
  assert.equal(readPlan(store, t0 + ENTRY_INTENT_TTL_MS + 1), null);
  assert.equal(store.data.has("9fit:purchase-plan:v1"), false);
});

test("intenção inválida ou futura é descartada e apagada", () => {
  const store = fakeStore({
    "9fit:entry-intent:v1": JSON.stringify({ intent: "https://evil.test", at: 100 }),
    "9fit:purchase-plan:v1": JSON.stringify({ plan: "annual", at: 9_999_999_999_999 }),
  });
  assert.equal(readEntry(store, 1_700_000_000_000), null);
  assert.equal(readPlan(store, 1_700_000_000_000), null);
  assert.equal(store.data.size, 0);
});
