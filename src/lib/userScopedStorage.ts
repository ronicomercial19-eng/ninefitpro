// Isolamento de estado local por conta (checklist desligado, item F).
//
// Regra: dado pessoal no localStorage vive numa chave com o id do dono
// (`<base>:<ownerId>`). Sem dono identificado, nada pessoal é lido nem
// gravado — trocar de conta no mesmo aparelho não herda estado da anterior.
//
// Migração das chaves legadas sem dono (ex.: "9fit:meu-app-onboarding"):
// o dono é desconhecido, então o valor legado NUNCA é adotado pela conta
// atual (seria vazar dado de outra pessoa) e também NÃO é apagado aqui
// (apagar dado alheio sem prova de dono é destrutivo). A chave legada fica
// inerte: nenhum código volta a lê-la. Onde existe fonte canônica na conta
// (ex.: activation_events do onboarding), ela repovoa o espelho local; onde
// era só cooldown/marca de exibição, o efeito é reexibir uma vez.

export type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function browserLocalStorage(): KeyValueStore | undefined {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
}

/** Chave isolada por dono, ou null sem dono (nada pessoal sem identidade). */
export function scopedStorageKey(base: string, ownerId: string | null | undefined): string | null {
  const owner = typeof ownerId === "string" ? ownerId.trim() : "";
  if (!base || !owner) return null;
  return `${base}:${owner}`;
}

export function readScopedItem(
  store: KeyValueStore | undefined,
  base: string,
  ownerId: string | null | undefined,
): string | null {
  const key = scopedStorageKey(base, ownerId);
  if (!store || !key) return null;
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

export function writeScopedItem(
  store: KeyValueStore | undefined,
  base: string,
  ownerId: string | null | undefined,
  value: string,
): boolean {
  const key = scopedStorageKey(base, ownerId);
  if (!store || !key) return false;
  try {
    store.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeScopedItem(
  store: KeyValueStore | undefined,
  base: string,
  ownerId: string | null | undefined,
): void {
  const key = scopedStorageKey(base, ownerId);
  if (!store || !key) return;
  try {
    store.removeItem(key);
  } catch {
    /* armazenamento opcional */
  }
}

// --- Revogação de medição de anúncios (ads-revoked) -------------------------
// Marcador local de retirada de consentimento NESTE aparelho, por conta.
// O servidor (fn_ads_choice) continua canônico; o marcador é um veto local:
// se a pessoa retirou aqui e a confirmação no servidor falhou ou ainda não
// voltou, nenhuma medição dispara até ela aceitar de novo neste aparelho
// (aceitar limpa o marcador). Outra conta no mesmo aparelho não é afetada,
// e o marcador legado sem dono ("9fit:ads-revoked") não é lido nem apagado.

export const ADS_REVOKED_BASE_KEY = "9fit:ads-revoked";

export function adsRevokedKey(ownerId: string | null | undefined): string | null {
  return scopedStorageKey(ADS_REVOKED_BASE_KEY, ownerId);
}

export function isAdsRevokedLocally(
  store: KeyValueStore | undefined,
  ownerId: string | null | undefined,
): boolean {
  const raw = readScopedItem(store, ADS_REVOKED_BASE_KEY, ownerId);
  if (raw === null) return false;
  const at = Number(raw);
  return Number.isFinite(at) && at > 0;
}

export function markAdsRevokedLocally(
  store: KeyValueStore | undefined,
  ownerId: string | null | undefined,
  now = Date.now(),
): void {
  writeScopedItem(store, ADS_REVOKED_BASE_KEY, ownerId, String(now));
}

export function clearAdsRevokedLocally(
  store: KeyValueStore | undefined,
  ownerId: string | null | undefined,
): void {
  removeScopedItem(store, ADS_REVOKED_BASE_KEY, ownerId);
}
