import { confirmedRead, type ConfirmedRead } from "./smartTreinoRead";

export { confirmedRead, type ConfirmedRead };

export const PERIODIZER_STALE =
  "Não foi possível atualizar. A última leitura confirmada continua na tela.";

export interface CatalogRead<T> {
  models: T[] | null;
  confirmed: T[] | null;
  stale: boolean;
  unread: boolean;
}

/** Falha ao ler modelos não vira "nenhum modelo cadastrado". */
export function modelCatalogAfterRead<T>(
  previous: T[] | null,
  failed: boolean,
  next: T[] | null,
): CatalogRead<T> {
  if (!failed && next) {
    return { models: next, confirmed: next, stale: false, unread: false };
  }
  if (previous) {
    return { models: previous, confirmed: previous, stale: true, unread: false };
  }
  return { models: null, confirmed: null, stale: false, unread: true };
}

export function periodizerListEmpty<T>(view: ConfirmedRead<T[]>): boolean {
  return (view.state === "ready" || view.state === "stale") && view.value.length === 0;
}

export function periodizerRecordMissing<T>(view: ConfirmedRead<T | null>): boolean {
  return (view.state === "ready" || view.state === "stale") && view.value == null;
}
