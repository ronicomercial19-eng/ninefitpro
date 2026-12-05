import { useEffect, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAthleteId } from "@/hooks/useAthleteId";
import { useOnboardings } from "@/hooks/useOnboardings";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { StudentSectionHeader } from "@/components/9fit/StudentSectionHeader";
import { AppActivationOnboarding } from "@/components/9fit/AppActivationOnboarding";
import { HubMissionsCard, type HubMissions } from "@/components/9fit/HubMissionsCard";
import { MeuAppOnboarding } from "@/components/9fit/MeuAppOnboarding";
import { QuickActivation } from "@/components/9fit/QuickActivation";
import { activationMode, activationModeSearch } from "@/lib/activationRoute";

type View = "ativacoes" | "onboarding";

/**
 * Perfil > Onboardings.
 *  /9fit/ativacao?mode=quick         -> Ativação rápida (3 respostas)
 *  /9fit/ativacao?mode=full          -> Ativações e ficha completa
 *  /9fit/ativacao?mode=tour          -> Conhecer o app (vídeos guiados)
 *  Legacy aliases: ?full=1 and ?view=onboarding remain supported.
 */
export default function NineFitAtivacao() {
  const [search, setSearch] = useSearchParams();
  const navigate = useNavigate();
  const mode = activationMode(search);
  const view: View = mode === "tour" ? "onboarding" : "ativacoes";
  const { athleteId } = useAthleteId();
  const onboardings = useOnboardings();
  const [missions, setMissions] = useState<HubMissions | null>(null);

  useEffect(() => {
    if (!athleteId) return;
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from("vw_hub_status" as any)
          .select("missao_avaliacao, missao_plano, missao_primeiro_treino, missao_3dias, missao_7dias")
          .eq("athlete_id", athleteId)
          .maybeSingle();
        if (cancelled || error || !data) return;
        const row = data as unknown as Record<string, boolean | null>;
        setMissions({
          missao_avaliacao: !!row.missao_avaliacao,
          missao_plano: !!row.missao_plano,
          missao_primeiro_treino: !!row.missao_primeiro_treino,
          missao_3dias: !!row.missao_3dias,
          missao_7dias: !!row.missao_7dias,
        });
      } catch {
        /* sem checklist: a página segue com o fluxo de ativação */
      }
    })();
    return () => { cancelled = true; };
  }, [athleteId]);

  const setView = (next: View) => setSearch(activationModeSearch(next === "onboarding" ? "tour" : "full"), { replace: true });

  // Entrada sem atrito: a primeira coisa é a ativação rápida (3 respostas), não o assistente completo.
  if (mode === "default" && view === "ativacoes") {
    if (onboardings.isPending) return <p className="p-12 text-center" role="status">Carregando…</p>;
    if (onboardings.data?.current === "ativacao_rapida") return <Navigate to="/9fit/ativacao?mode=quick" replace />;
  }

  return (
    <div className="fitpro-orange min-h-screen bg-background pb-28">
      <StudentSectionHeader
        kicker="9FIT // ONBOARDINGS"
        title={mode === "quick" ? "Ativação rápida" : view === "onboarding" ? "Conhecer o app" : "Ativações"}
        description={mode === "quick" ? "Responda três perguntas para personalizar seu início." : view === "onboarding" ? "Aprenda a usar o app com vídeos guiados." : "Missões e ficha completa, no seu ritmo."}
      />

      {mode !== "quick" && <div className="px-4 my-4">
        <div className="glass-mission rounded-full p-1 flex gap-1" role="tablist" aria-label="Onboardings">
          {([
            { k: "ativacoes", l: "Ativações" },
            { k: "onboarding", l: "Conhecer o app" },
          ] as { k: View; l: string }[]).map((t) => (
            <button
              key={t.k}
              role="tab"
              aria-selected={view === t.k}
              onClick={() => setView(t.k)}
              className={`flex-1 py-2 rounded-full text-[10px] font-display uppercase tracking-widest transition-all ${
                view === t.k ? "bg-primary text-primary-foreground" : "text-muted-foreground"
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>
      </div>}

      {mode === "quick" ? (
        <QuickActivation
          open
          onClose={() => navigate("/9fit/os", { replace: true })}
          onDone={() => setSearch(activationModeSearch("full"), { replace: true })}
        />
      ) : view === "onboarding" ? (
        <MeuAppOnboarding />
      ) : (
        <div className="space-y-4">
          {missions && (
            <div className="px-4">
              <HubMissionsCard missions={missions} />
            </div>
          )}
          <AppActivationOnboarding />
        </div>
      )}

      <BottomNavigation />
    </div>
  );
}
