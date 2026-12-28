export interface CommunityFeedRead<T> {
  items: T[] | null;
  confirmed: T[] | null;
  stale: boolean;
  unread: boolean;
}

export interface CommunityFeedCopy {
  status: string;
  empty: string | null;
  alert: string | null;
}

/** Feed já confirmado não vira "nenhuma publicação" se a comunidade falhar de novo. */
export function communityFeedAfterRead<T>(
  previous: T[] | null,
  failed: boolean,
  next: T[] | null,
): CommunityFeedRead<T> {
  if (!failed && next) {
    return { items: next, confirmed: next, stale: false, unread: false };
  }
  if (previous) {
    return { items: previous, confirmed: previous, stale: true, unread: false };
  }
  return { items: null, confirmed: null, stale: false, unread: true };
}

export function communityFeedCopy<T>(
  read: CommunityFeedRead<T>,
  loading: boolean,
  errorMessage?: string | null,
): CommunityFeedCopy {
  if (loading && read.unread) {
    return {
      status: "Lendo o feed da comunidade…",
      empty: null,
      alert: null,
    };
  }
  if (read.unread || !read.items) {
    const configured = Boolean(
      errorMessage && /configurad|não há feed confirmado/i.test(errorMessage),
    );
    return {
      status: "Leitura do feed não confirmada.",
      empty: null,
      alert: configured
        ? errorMessage!
        : "Não foi possível consultar a comunidade. Isso não significa que não há publicações.",
    };
  }
  const alert = read.stale
    ? "Não foi possível atualizar. A última leitura confirmada continua na tela."
    : null;
  if (read.items.length === 0) {
    return {
      status: "Nenhuma publicação disponível.",
      empty: "Nenhuma publicação disponível.",
      alert,
    };
  }
  return {
    status: `${read.items.length} publicações`,
    empty: null,
    alert,
  };
}
