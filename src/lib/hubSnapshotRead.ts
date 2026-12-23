export type HubScoreStatus =
  | "loading"
  | "available"
  | "calibrating"
  | "stale"
  | "error"
  | "offline";

/** Snapshot do Hub: leitura anterior vale enquanto a nova não confirma. */
export const HUB_SNAPSHOT_STALE_MS = 30_000;
export const HUB_SNAPSHOT_GC_MS = 10 * 60_000;

/**
 * Chave por usuário + atleta: cache nunca atravessa identidade.
 * Sem placeholder entre chaves — trocar de atleta volta para "loading",
 * nunca mostra o snapshot de outra pessoa nem zeros inventados.
 */
export function hubSnapshotQueryKey(
  userId: string | null | undefined,
  athleteId: string | null | undefined,
) {
  return ["hub-snapshot", userId ?? null, athleteId ?? null] as const;
}

export interface HubSnapshotReadState {
  online: boolean;
  hasAthlete: boolean;
  /** Primeira leitura ainda sem dado confirmado. */
  isPending: boolean;
  isError: boolean;
  /** Existe snapshot confirmado em cache (mesmo que vencido). */
  hasData: boolean;
  /** Status derivado do próprio snapshot, quando ele existe. */
  snapshotStatus: HubScoreStatus;
}

/**
 * Sem zero falso: pendente sem cache é "loading" (skeleton), não 0.
 * Com cache, refetch em segundo plano mantém a leitura anterior;
 * erro com cache vira "stale", não apaga o que já foi confirmado.
 */
export function resolveHubScoreStatus(state: HubSnapshotReadState): HubScoreStatus {
  if (!state.hasAthlete) return "calibrating";
  if (!state.online) return "offline";
  if (state.isPending && !state.hasData) return "loading";
  if (state.isError) return state.hasData ? "stale" : "error";
  return state.snapshotStatus;
}
