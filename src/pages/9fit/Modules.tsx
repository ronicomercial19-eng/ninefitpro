import { ArrowLeft, CircleUserRound, GraduationCap, Settings2, Share2, ShoppingBag } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ACADEMY_URL } from "@/lib/moduleUrls";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { EcosystemGrid } from "@/components/9fit/EcosystemGrid";
import { StudentSectionHeader } from "@/components/9fit/StudentSectionHeader";

export default function NineFitModules() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const grid = params.get("view") === "grid";

  return (
    <div className="min-h-screen bg-background pb-32">
      <StudentSectionHeader
        kicker="9FIT // ECOSSISTEMA"
        title="Seu universo 9FIT"
        description="Escolha uma experiência. Explore no seu ritmo."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate("/9fit/hub")}
              className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-muted-foreground transition hover:border-primary/40 hover:text-primary"
              aria-label="Voltar ao Hub"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate("/9fit/profile")}
              className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-muted-foreground transition hover:border-primary/40 hover:text-primary"
              aria-label="Abrir perfil"
            >
              <CircleUserRound className="h-4 w-4" />
            </button>
          </div>
        }
      />

      <main className="mx-auto max-w-5xl px-4 sm:px-6 mt-5 pb-[calc(7rem+env(safe-area-inset-bottom))]">
        {/* Acesso direto: entradas que antes só existiam no Perfil (Compartilhar/
            Configurações/Loja) e o embed com destino aprovado (Academy).
            Nome → estado → ação, sem abrir o grid. */}
        <section aria-label="Acesso direto" className="mb-5">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-primary">Acesso direto</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { icon: Share2, label: "Compartilhar conquistas", state: "Cards dos seus registros prontos para postar", action: "Compartilhar", to: "/9fit/compartilhar" },
              { icon: Settings2, label: "Configurações", state: "Player, animações, conta e suporte", action: "Ajustar", to: "/9fit/settings" },
              { icon: ShoppingBag, label: "Loja 9FIT", state: "Catálogo externo: confira produto e total ao abrir", action: "Abrir loja", to: "/9fit/store" },
              { icon: GraduationCap, label: "Academy Nine", state: "Cursos e formações da Nine, dentro do app", action: "Abrir Academy", to: `/9fit/embed?title=${encodeURIComponent("Academy Nine")}&url=${encodeURIComponent(ACADEMY_URL)}` },
            ].map(({ icon: Icon, label, state, action, to }) => (
              <Link key={label} to={to} className="flex min-h-11 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-primary/40">
                <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-foreground">{label}</span>
                  <span className="block text-sm text-muted-foreground">{state}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-primary">{action} <span aria-hidden="true">→</span></span>
              </Link>
            ))}
          </div>
        </section>
        <div className="mb-4 flex justify-end">
          <button
            type="button"
            className="min-h-11 rounded-full border border-white/15 px-4 text-sm text-primary"
            onClick={() => {
              const next = new URLSearchParams(params);
              if (grid) next.delete("view");
              else next.set("view", "grid");
              setParams(next, { replace: true });
            }}
          >
            {grid ? "Ver holograma" : "Ver em grade"}
          </button>
        </div>
        <EcosystemGrid showHeader={false} showAll variant={grid ? "grid" : "hologram"} />
      </main>

      <BottomNavigation />
    </div>
  );
}
