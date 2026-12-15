import { mergeHealthCatalog, type HealthVideo } from "./healthFlixCatalog";

export interface LocalLibraryRow {
  id?: string | null;
  external_id?: string | null;
  name?: string | null;
  category?: string | null;
  thumbnail_url?: string | null;
  player_url?: string | null;
  slug?: string | null;
  payload?: { fitpro_hidden?: boolean; fitpro_override?: boolean } | null;
  updated_at?: string | null;
}

export interface ProfessorHealthFlixSnapshot {
  externalAvailable: boolean;
  items: HealthVideo[];
  hiddenItems: HealthVideo[];
  localCount: number;
}

export interface ProfessorHealthFlixAttempt {
  externalFailed: boolean;
  localFailed: boolean;
  remoteItems: unknown[];
  localRows: LocalLibraryRow[];
}

export interface ProfessorHealthFlixRead {
  snapshot: ProfessorHealthFlixSnapshot | null;
  confirmed: ProfessorHealthFlixSnapshot | null;
  stale: boolean;
  unread: boolean;
}

export const PROFESSOR_HEALTHFLIX_UNREAD: ProfessorHealthFlixRead = {
  snapshot: null,
  confirmed: null,
  stale: false,
  unread: true,
};

function hiddenItems(localRows: LocalLibraryRow[]): HealthVideo[] {
  return mergeHealthCatalog(
    [],
    localRows
      .filter((row) => row.payload?.fitpro_hidden === true)
      .map((row) => ({
        ...row,
        payload: { ...row.payload, fitpro_hidden: false },
      })),
  );
}

function snapshotFrom(
  externalAvailable: boolean,
  remoteItems: unknown[],
  localRows: LocalLibraryRow[],
): ProfessorHealthFlixSnapshot {
  const items = mergeHealthCatalog(externalAvailable ? remoteItems : [], localRows);
  return {
    externalAvailable,
    items,
    hiddenItems: hiddenItems(localRows),
    localCount: externalAvailable
      ? localRows.filter(
          (row) =>
            row.payload?.fitpro_hidden !== true &&
            String(row.external_id || row.id || row.slug || ""),
        ).length
      : items.length,
  };
}

/**
 * O catálogo do professor não pode parecer vazio quando a HealthFlix não responde.
 * Publicações locais continuam editáveis, mas não substituem a API para o aluno.
 * Uma atualização que falha conserva a última leitura confirmada.
 */
export function professorHealthFlixAfterRead(
  previous: ProfessorHealthFlixSnapshot | null,
  attempt: ProfessorHealthFlixAttempt,
): ProfessorHealthFlixRead {
  if (!attempt.externalFailed && !attempt.localFailed) {
    const next = snapshotFrom(true, attempt.remoteItems, attempt.localRows);
    return { snapshot: next, confirmed: next, stale: false, unread: false };
  }

  if (attempt.externalFailed && !attempt.localFailed && !previous) {
    const next = snapshotFrom(false, [], attempt.localRows);
    return { snapshot: next, confirmed: next, stale: false, unread: false };
  }

  if (previous) {
    return { snapshot: previous, confirmed: previous, stale: true, unread: false };
  }

  return PROFESSOR_HEALTHFLIX_UNREAD;
}

export function professorHealthFlixStatus(
  read: ProfessorHealthFlixRead,
  loading: boolean,
): string {
  if (loading && read.unread) return "Consultando o catálogo HealthFlix…";
  if (read.unread) return "Leitura do catálogo não confirmada.";
  const snap = read.snapshot;
  if (!snap) return "Leitura do catálogo não confirmada.";
  if (!snap.externalAvailable) {
    if (snap.localCount === 0) {
      return "Catálogo externo indisponível. Nenhuma publicação local.";
    }
    if (snap.localCount === 1) {
      return "Catálogo externo indisponível. 1 publicação local continua editável e não substitui a HealthFlix para o aluno.";
    }
    return `Catálogo externo indisponível. ${snap.localCount} publicações locais continuam editáveis e não substituem a HealthFlix para o aluno.`;
  }
  const hidden = snap.hiddenItems.length === 1 ? "oculto" : "ocultos";
  return `${snap.items.length} conteúdos disponíveis · ${snap.hiddenItems.length} ${hidden}`;
}

/** Só a lista confirmada da API pode dizer que não há vídeo. */
export function professorHealthFlixEmptyCopy(read: ProfessorHealthFlixRead): string | null {
  if (!read.snapshot || read.unread || read.snapshot.items.length > 0) return null;
  if (!read.snapshot.externalAvailable) return null;
  return "Nenhum vídeo disponível no catálogo.";
}
