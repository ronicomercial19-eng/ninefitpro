/**
 * Janela de renderização + imagem por slot + vizinhas de rota (itens 5.7/5.8).
 * Puro de propósito: a contagem de itens renderizados é testável sem montar tela.
 *
 * Regra: lista longa nunca monta inteira de uma vez. A busca pode trazer a
 * janela dela (Notificações: limit 50 no banco), mas o DOM recebe uma página
 * por vez e "Mostrar mais" abre a próxima — sem virtualização pesada.
 */
export const NOTIFICATION_PAGE = 20;
export const HEALTHFLIX_ROW_PAGE = 8;
/** Grade do HealthFlix já paginava em 24; constante nomeia o contrato. */
export const HEALTHFLIX_GRID_PAGE = 24;

/** Itens que entram no DOM agora. `visible` fora da faixa é preso ao total. */
export function windowSlice<T>(items: readonly T[], visible: number): T[] {
  const count = Math.max(0, Math.min(Math.floor(visible) || 0, items.length));
  return items.slice(0, count);
}

/** Próxima janela ao tocar "Mostrar mais", sem passar do total. */
export function nextVisible(total: number, visible: number, page: number): number {
  return Math.min(Math.max(0, total), Math.max(0, visible) + Math.max(1, page));
}

export function hasMore(total: number, visible: number): boolean {
  return visible < total;
}

/** "Mostrando 20 de 50" só quando há mais escondido; lista inteira não ganha ruído. */
export function windowLabel(total: number, visible: number): string | null {
  if (!hasMore(total, visible)) return null;
  return `Mostrando ${Math.min(visible, total)} de ${total}`;
}

/* ------------------------------------------------------------------ imagem */

export type ImageSlot = "hero" | "card" | "rail" | "thumb";

export interface CoverSources {
  cover_hd_url?: string | null;
  cover_16x9_url?: string | null;
  cover_url?: string | null;
  thumbnail?: string | null;
}

/**
 * Fonte certa pro tamanho do slot: card pequeno não baixa o HD do hero.
 * HD só entra primeiro no hero; nos demais é último recurso (fallback de erro).
 */
export function coverSources(item: CoverSources, slot: ImageSlot): string[] {
  const bySlot: Record<ImageSlot, Array<string | null | undefined>> = {
    hero: [item.cover_hd_url, item.cover_16x9_url, item.cover_url, item.thumbnail],
    card: [item.cover_16x9_url, item.cover_url, item.thumbnail, item.cover_hd_url],
    rail: [item.cover_16x9_url, item.cover_url, item.thumbnail, item.cover_hd_url],
    thumb: [item.thumbnail, item.cover_url, item.cover_16x9_url, item.cover_hd_url],
  };
  return [...new Set(bySlot[slot].filter(Boolean))] as string[];
}

export interface ImageAttrs {
  width: number;
  height: number;
  sizes: string;
  loading: "eager" | "lazy";
  decoding: "async";
}

/** Dimensão declarada (sem salto de layout) + sizes do slot + lazy fora do hero. */
export function imageAttrs(slot: ImageSlot): ImageAttrs {
  switch (slot) {
    case "hero":
      return { width: 1280, height: 720, sizes: "100vw", loading: "eager", decoding: "async" };
    case "rail":
      return { width: 512, height: 288, sizes: "256px", loading: "lazy", decoding: "async" };
    case "thumb":
      return { width: 112, height: 112, sizes: "56px", loading: "lazy", decoding: "async" };
    case "card":
    default:
      return {
        width: 640,
        height: 360,
        sizes: "(max-width: 640px) 50vw, 320px",
        loading: "lazy",
        decoding: "async",
      };
  }
}

/* ------------------------------------------------------------------- rotas */

/** Ordem da navegação inferior do aluno: vizinha é quem está do lado. */
export const STUDENT_NAV_ROUTES = ["/9fit/os", "/9fit/train", "/9fit/hub", "/9fit/profile"] as const;

/** Destinos que o Hub abre com frequência (sino e módulos em destaque). */
const HUB_EXTRAS = ["/9fit/notificacoes", "/9fit/healthflix", "/9fit/modules"];
const EXTRA_NEIGHBORS: Record<string, string[]> = {
  "/9fit/hub": HUB_EXTRAS,
  "/9fit/healthflix": ["/9fit/hub", "/9fit/biblioteca"],
  "/9fit/notificacoes": ["/9fit/hub"],
  "/9fit/modules": ["/9fit/hub", "/9fit/healthflix"],
};

export function normalizeRoute(pathname: string): string {
  const clean = pathname.split(/[?#]/)[0].replace(/\/+$/, "");
  return clean || "/";
}

/**
 * Rotas pra pré-carregar a partir da atual: vizinhas da navegação inferior
 * mais os destinos frequentes da tela. Nunca inclui a própria rota.
 */
export function neighborRoutes(pathname: string): string[] {
  const current = normalizeRoute(pathname);
  const out: string[] = [];
  const index = STUDENT_NAV_ROUTES.indexOf(current as (typeof STUDENT_NAV_ROUTES)[number]);
  if (index >= 0) {
    if (index > 0) out.push(STUDENT_NAV_ROUTES[index - 1]);
    if (index < STUDENT_NAV_ROUTES.length - 1) out.push(STUDENT_NAV_ROUTES[index + 1]);
  }
  for (const extra of EXTRA_NEIGHBORS[current] ?? []) out.push(extra);
  return [...new Set(out)].filter((route) => route !== current);
}

export interface ConnectionHint {
  saveData?: boolean;
  effectiveType?: string;
  online?: boolean;
}

/** Prefetch é luxo: economia de dados, 2G ou offline desligam. */
export function shouldPrefetch(hint: ConnectionHint): boolean {
  if (hint.online === false) return false;
  if (hint.saveData) return false;
  if (hint.effectiveType === "slow-2g" || hint.effectiveType === "2g") return false;
  return true;
}
