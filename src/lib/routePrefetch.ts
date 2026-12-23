import { neighborRoutes, normalizeRoute, shouldPrefetch } from "./performanceWindow";

/**
 * Prefetch de chunk das rotas vizinhas (item 5.8).
 * Os import() dinâmicos apontam pros mesmos módulos que o App.tsx carrega com
 * lazy(): o Vite reaproveita o chunk, então pré-carregar aqui faz a troca de
 * rota abrir sem cair no fallback. Falha de prefetch não quebra nada — a
 * navegação de verdade tenta de novo (o registro é limpo no erro).
 * Encosto declarado: #159 (offline/PWA) mexe no App.tsx; aqui não tocamos
 * nele, o gatilho vive na navegação inferior.
 */
const LOADERS: Record<string, () => Promise<unknown>> = {
  "/9fit/os": () => import("@/pages/9fit/OS"),
  "/9fit/train": () => import("@/pages/9fit/Train"),
  "/9fit/hub": () => import("@/pages/9fit/Hub"),
  "/9fit/profile": () => import("@/pages/9fit/Profile"),
  "/9fit/notificacoes": () => import("@/pages/9fit/Notificacoes"),
  "/9fit/healthflix": () => import("@/pages/9fit/HealthFlix"),
  "/9fit/biblioteca": () => import("@/pages/9fit/Biblioteca"),
  "/9fit/modules": () => import("@/pages/9fit/Modules"),
};

const started = new Set<string>();

function connectionHint() {
  const nav = typeof navigator === "undefined" ? undefined : navigator;
  const connection = (nav as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } } | undefined)
    ?.connection;
  return {
    saveData: connection?.saveData,
    effectiveType: connection?.effectiveType,
    online: nav?.onLine,
  };
}

/** Pré-carrega uma rota (intenção: hover/foco/toque na navegação). */
export function prefetchRoute(path: string): void {
  const route = normalizeRoute(path);
  const loader = LOADERS[route];
  if (!loader || started.has(route)) return;
  if (!shouldPrefetch(connectionHint())) return;
  started.add(route);
  loader().catch(() => {
    started.delete(route);
  });
}

/**
 * Pré-carrega as vizinhas da rota atual quando o aparelho está ocioso,
 * pra primeira troca já sair do cache de chunk em vez da tela de espera.
 */
export function prefetchNeighbors(pathname: string): void {
  const targets = neighborRoutes(pathname).filter((route) => LOADERS[route] && !started.has(route));
  if (!targets.length || !shouldPrefetch(connectionHint())) return;
  // Carrega uma rota por vez para evitar disputar banda com a tela atual.
  const run = () => {
    const next = () => {
      if (!shouldPrefetch(connectionHint())) return;
      const route = targets.shift();
      if (!route) return;
      prefetchRoute(route);
      window.setTimeout(next, 350);
    };
    next();
  };
  if (typeof window === "undefined") return;
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void })
    .requestIdleCallback;
  if (typeof idle === "function") idle.call(window, run, { timeout: 2000 });
  else window.setTimeout(run, 600);
}
