export interface HealthFlixAdminSnapshot<TItem> {
  items: TItem[];
  hiddenItems: TItem[];
  externalAvailable: boolean;
}

export interface HealthFlixAdminRead<TItem> {
  snapshot: HealthFlixAdminSnapshot<TItem> | null;
  confirmed: HealthFlixAdminSnapshot<TItem> | null;
  stale: boolean;
  unread: boolean;
}

export interface HealthFlixAdminCopy {
  status: string;
  empty: string | null;
  alert: string | null;
  reconnect: boolean;
}

/** Catálogo já confirmado não vira "nenhum vídeo" se a HealthFlix falhar de novo. */
export function healthflixAdminAfterRead<TItem>(
  previous: HealthFlixAdminSnapshot<TItem> | null,
  failed: boolean,
  next: HealthFlixAdminSnapshot<TItem> | null,
): HealthFlixAdminRead<TItem> {
  if (!failed && next) {
    return { snapshot: next, confirmed: next, stale: false, unread: false };
  }
  if (previous) {
    return { snapshot: previous, confirmed: previous, stale: true, unread: false };
  }
  return { snapshot: null, confirmed: null, stale: false, unread: true };
}

export function healthflixAdminCopy<TItem>(
  read: HealthFlixAdminRead<TItem>,
  loading: boolean,
): HealthFlixAdminCopy {
  if (loading && read.unread) {
    return {
      status: "Lendo o catálogo HealthFlix…",
      empty: null,
      alert: null,
      reconnect: false,
    };
  }
  if (read.unread) {
    return {
      status: "Leitura do catálogo não confirmada.",
      empty: null,
      alert:
        "Não foi possível consultar o HealthFlix. Isso não significa que o catálogo está vazio.",
      reconnect: false,
    };
  }
  const snapshot = read.snapshot;
  if (!snapshot) {
    return {
      status: "Leitura do catálogo não confirmada.",
      empty: null,
      alert:
        "Não foi possível consultar o HealthFlix. Isso não significa que o catálogo está vazio.",
      reconnect: false,
    };
  }
  const count = snapshot.items.length;
  const hidden = snapshot.hiddenItems.length;
  const alert = read.stale
    ? "Não foi possível atualizar. A última leitura confirmada continua na tela."
    : null;
  if (!snapshot.externalAvailable) {
    return {
      status:
        count > 0
          ? `Catálogo externo indisponível · ${count} conteúdos locais da última leitura`
          : "Catálogo externo indisponível. Isso não confirma que não há vídeos.",
      empty: null,
      alert,
      reconnect: !read.stale,
    };
  }
  return {
    status: `${count} conteúdos disponíveis · ${hidden} ocultos`,
    empty: count === 0 ? "Nenhum vídeo disponível no catálogo." : null,
    alert,
    reconnect: false,
  };
}
