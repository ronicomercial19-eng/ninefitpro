import { useEffect, useTransition } from "react";
import { House, Dumbbell, Crown, LayoutGrid, UserRound } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useBlockingOverlay } from "@/hooks/useBlockingOverlay";
import { prefetchNeighbors, prefetchRoute } from "@/lib/routePrefetch";

/**
 * Bottom Navigation v5 — canonical FitPro structure.
 * Início (OS) · Treino · Planos (destaque central, desligado) · Hub · Perfil
 *
 * Performance (5.8): vizinhas pré-carregam no ocioso e no toque/hover/foco;
 * a troca usa transition, então a tela atual continua visível enquanto a
 * próxima monta — nada de tela preta "CARREGANDO…" entre rotas.
 */
const navItems = [
  { icon: House, label: "INÍCIO", path: "/9fit/os" },
  { icon: Dumbbell, label: "TREINO", path: "/9fit/train" },
  { icon: Crown, label: "PLANOS", path: "/9fit/planos", center: true },
  { icon: LayoutGrid, label: "HUB", path: "/9fit/hub" },
  { icon: UserRound, label: "PERFIL", path: "/9fit/profile" },
];
const ARIA_LABELS: Record<string, string> = {
  "INÍCIO": "Início",
  "TREINO": "Treino",
  "PLANOS": "Planos",
  "HUB": "Hub",
  "PERFIL": "Perfil",
};
// Desligado: assinatura tem porta única em /9fit/planos; centro não volta sem decisão do Roni.
const SHOW_CENTER_PRIME = false;

export function BottomNavigation() {
  const location = useLocation();
  const navigate = useNavigate();
  const blockedByOverlay = useBlockingOverlay();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    prefetchNeighbors(location.pathname);
  }, [location.pathname]);

  if (blockedByOverlay) return null;

  const go = (path: string) => {
    if (path === location.pathname) return;
    prefetchRoute(path);
    startTransition(() => navigate(path));
  };

  return (
    <nav data-bottom-nav aria-label="Navegação do aluno" aria-busy={pending || undefined} className="fixed bottom-3 left-3 right-3 z-40 pb-safe">
      <div className="mx-auto max-w-md rounded-[22px] border border-white/10 bg-card/95 shadow-[0_18px_48px_rgba(0,0,0,.55)] backdrop-blur-xl">
        <div className="grid grid-cols-4 items-center h-[68px] px-1">
          {navItems.filter(item => SHOW_CENTER_PRIME || !item.center).map(({ icon: Icon, label, path, center }) => {
            const premium = center;
            const isActive =
              location.pathname === path ||
              (path === "/9fit/os" && location.pathname === "/9fit") ||
              (path === "/9fit/hub" && location.pathname.startsWith("/9fit/hub"));
            return (
              <button
                key={path}
                type="button"
                onClick={() => go(path)}
                onPointerEnter={() => prefetchRoute(path)}
                onFocus={() => prefetchRoute(path)}
                aria-current={isActive ? "page" : undefined}
                aria-label={ARIA_LABELS[label] ?? label}
                title={ARIA_LABELS[label] ?? label}
                className={`flex flex-col items-center justify-center gap-1 min-w-0 h-full rounded-[18px] transition-colors relative ${
                  isActive ? "text-primary bg-primary/[0.09]" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {center ? (
                  <div
                    className={`w-14 h-14 -mt-7 rounded-full flex items-center justify-center transition-all border ${
                      isActive
                        ? "bg-primary text-primary-foreground border-primary"
                        : premium
                        ? "bg-elevated border-primary/40 text-primary"
                        : "bg-elevated border-white/10 text-foreground"
                    }`}
                    style={{ boxShadow: "0 0 28px -6px hsl(var(--primary) / 0.55)" }}
                  >
                    <Icon aria-hidden="true" size={22} strokeWidth={1.7} />
                  </div>
                ) : (
                  <Icon aria-hidden="true" size={22} strokeWidth={1.7} />
                )}
                <span className="text-[11px] font-medium">{ARIA_LABELS[label]}</span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
