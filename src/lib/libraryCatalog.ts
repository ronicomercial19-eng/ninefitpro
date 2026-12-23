/**
 * Fonte única de leitura da Biblioteca Pro (item 4.3).
 *
 * Causa dos 2 cards do mesmo vídeo: `library_items` tem UNIQUE(type,
 * external_id) e o acervo guarda o mesmo conteúdo sob aliases legados
 * (videos/video/streaming/aula...). A tela lia todos os aliases sem
 * deduplicar. Miniatura preta: thumbnail_url cru (vazio/relativo/quebrado)
 * ia direto pro <img> sem fallback. Link indisponível: player_url cru
 * (relativo/sem https) abria em nova aba e morria fora do app.
 *
 * Aqui a leitura normaliza uma vez só: tipo canônico, miniatura e link só
 * valem se forem utilizáveis, duplicados viram um card só (fica a linha
 * mais completa, campos que faltam vêm da outra). Sem miniatura/link
 * válidos o card diz isso — nunca finge que tem.
 */

export interface LibraryRow {
  id?: string | null;
  external_id?: string | null;
  slug?: string | null;
  name?: string | null;
  title?: string | null;
  category?: string | null;
  type?: string | null;
  thumbnail_url?: string | null;
  thumbnail?: string | null;
  player_url?: string | null;
  playerUrl?: string | null;
  url?: string | null;
  payload?: Record<string, unknown> | null;
  updated_at?: string | null;
}

export interface LibraryCard {
  id: string;
  title: string;
  category: string | null;
  type: string;
  /** Miniatura utilizável (https ou caminho do app) ou null = sem miniatura. */
  thumbnail: string | null;
  /** Destino utilizável: https externo ou rota interna "/...". Null = indisponível. */
  playerUrl: string | null;
  external: boolean;
}

const TYPE_ALIASES: Record<string, string> = {
  video: "videos", videos: "videos", streaming: "videos", aula: "videos",
  class: "videos", "treino-video": "videos", treino_video: "videos",
  infoproduto: "infoproducts", infoproducts: "infoproducts",
  ebook: "infoproducts", ebooks: "infoproducts", pdf: "infoproducts",
  app: "apps", apps: "apps",
  metodos: "nineMethods", protocolo: "nineMethods", protocolos: "nineMethods",
  ninemethods: "nineMethods",
  desafios: "challenges", challenges: "challenges",
  avaliacoes: "assessments", assessments: "assessments",
  certificacoes: "certifications", certifications: "certifications",
};

export function canonicalLibraryType(type: unknown): string {
  const raw = String(type ?? "").trim();
  return TYPE_ALIASES[raw.toLowerCase()] ?? raw;
}

function clean(value: unknown): string | null {
  const text = typeof value === "string" ? value.trim() : "";
  return text ? text : null;
}

/** Só https externo ou rota interna do app contam como destino/miniatura. */
export function usableLibraryUrl(value: unknown): string | null {
  const url = clean(value);
  if (!url) return null;
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function payloadText(row: LibraryRow, keys: string[]): string | null {
  for (const key of keys) {
    const value = clean(row.payload?.[key]);
    if (value) return value;
  }
  return null;
}

function normalizeKeyText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\s+/g, " ").trim();
}

function dedupeKey(card: LibraryCard, row: LibraryRow): string {
  // Mesmo player = mesmo vídeo, mesmo que o alias/external_id divirja.
  if (card.playerUrl) {
    return `url:${card.playerUrl.replace(/\/+$/, "").toLowerCase()}`;
  }
  const external = clean(row.external_id) ?? clean(row.slug);
  if (external) return `ext:${card.type}:${external.toLowerCase()}`;
  return `title:${card.type}:${normalizeKeyText(card.title)}:${normalizeKeyText(card.category ?? "")}`;
}

function completeness(card: LibraryCard, row: LibraryRow): number {
  return (card.thumbnail ? 2 : 0) + (card.playerUrl ? 2 : 0)
    + (card.category ? 1 : 0)
    + (String(row.type ?? "") === card.type ? 1 : 0);
}

export function normalizeLibraryItems(rows: LibraryRow[]): LibraryCard[] {
  const byKey = new Map<string, { card: LibraryCard; row: LibraryRow; score: number }>();
  const order: string[] = [];
  for (const row of rows ?? []) {
    if (!row || typeof row !== "object") continue;
    if (row.payload?.fitpro_hidden === true) continue;
    const title = clean(row.name) ?? clean(row.title) ?? "Sem título";
    const playerUrl = usableLibraryUrl(
      clean(row.player_url) ?? clean(row.playerUrl) ?? clean(row.url)
      ?? payloadText(row, ["playerUrl", "videoUrl", "detailUrl", "url"]),
    );
    const card: LibraryCard = {
      id: clean(row.id) ?? title,
      title,
      category: clean(row.category),
      type: canonicalLibraryType(row.type),
      thumbnail: usableLibraryUrl(
        clean(row.thumbnail_url) ?? clean(row.thumbnail)
        ?? payloadText(row, ["thumbnailUrl", "coverUrl", "cover", "image"]),
      ),
      playerUrl,
      external: Boolean(playerUrl?.startsWith("https://")),
    };
    const key = dedupeKey(card, row);
    const score = completeness(card, row);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { card, row, score });
      order.push(key);
      continue;
    }
    // Duplicado: fica a linha mais completa; o que falta nela vem da outra.
    const winner = score > existing.score ? { card, row, score } : existing;
    const loser = winner === existing ? card : existing.card;
    winner.card = {
      ...winner.card,
      thumbnail: winner.card.thumbnail ?? loser.thumbnail,
      playerUrl: winner.card.playerUrl ?? loser.playerUrl,
      external: Boolean((winner.card.playerUrl ?? loser.playerUrl)?.startsWith("https://")),
      category: winner.card.category ?? loser.category,
    };
    byKey.set(key, winner);
  }
  return order.map((key) => byKey.get(key)!.card);
}
