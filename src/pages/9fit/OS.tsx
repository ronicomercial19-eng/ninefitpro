import { studentFirstName } from "@/lib/studentGreeting";
import { useSyncScore } from "@/hooks/useSyncScore";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { OSDashboard } from "@/components/9fit/OSDashboard";
import { lazy, Suspense } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useAthleteId } from "@/hooks/useAthleteId";
import { useAthleteScores } from "@/hooks/useAthleteScores";
import { type CycleStatus } from "@/components/9fit/cycleStatus";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { withTimeout } from "@/lib/withTimeout";
import { useOnboardings } from '@/hooks/useOnboardings';
import { Link } from 'react-router-dom';


const QuickTrainModal = lazy(() => import("@/components/9fit/QuickTrainModal").then(module => ({ default: module.QuickTrainModal })));
const MotivationalQuoteModal = lazy(() => import("@/components/9fit/MotivationalQuoteModal").then(module => ({ default: module.MotivationalQuoteModal })));

export default function NineFitOS() {
  const { profile } = useAuth();
  const { athleteId, athleteName, loading: athleteLoading } = useAthleteId();
  const onboardings = useOnboardings(!!athleteId);
  const { data: scores } = useAthleteScores(athleteId);
  const sync=useSyncScore(athleteId);
  const [cycleStatus, setCycleStatus] = useState<CycleStatus>("loading");
  const [cycleError, setCycleError] = useState(false);
  const [cycleRetry, setCycleRetry] = useState(0);
  const [showQuickTrain, setShowQuickTrain] = useState(false);
  const [showMotivationalQuote, setShowMotivationalQuote] = useState(false);
  const name = studentFirstName(athleteName, profile?.full_name);

  useEffect(() => {
    const handlerTrain = () => setShowQuickTrain(true);
    const handlerQuote = () => setShowMotivationalQuote(true);
    window.addEventListener('9fit:open-quick-train', handlerTrain);
    window.addEventListener('9fit:open-motivational-quote', handlerQuote);
    return () => {
      window.removeEventListener('9fit:open-quick-train', handlerTrain);
      window.removeEventListener('9fit:open-motivational-quote', handlerQuote);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!athleteId) {
      setCycleError(false);
      setCycleStatus(athleteLoading ? "loading" : "unavailable");
      return;
    }
    setCycleError(false);
    setCycleStatus("loading");
    void (async () => {
      try {
        const { data, error } = await withTimeout(
          supabase.from("vw_fitpro_performance_overview" as any).select("plan_title").eq("athlete_id", athleteId).maybeSingle(),
          8000,
        );
        if (cancelled) return;
        if (error) throw error;
        setCycleStatus((data as { plan_title?: string | null } | null)?.plan_title ? "active" : "none");
      } catch {
        if (cancelled) return;
        setCycleError(true);
        setCycleStatus("unavailable");
      }
    })();
    return () => { cancelled = true; };
  }, [athleteId, athleteLoading, cycleRetry]);
  return (
    <div className="fit-os-grid min-h-screen bg-background pb-28">
      <OSDashboard
        name={name}
        syncScore={sync.value}
        scoreStatus={athleteLoading ? "loading" : sync.status}
        weekly={scores?.weekly ?? null}
        cycleStatus={cycleStatus}
      />
      {/* Avisos chegam depois das consultas: ficam abaixo para não empurrar a tela (CLS). */}
      {onboardings.data?.current === 'ativacao_rapida' && (
        <section className="mx-4 mt-3 rounded-xl border border-primary/30 bg-primary/10 p-4" aria-label="Primeiros passos">
          <p className="text-sm font-semibold">Prepare seu app em três respostas</p>
          <p className="mt-1 text-xs text-muted-foreground">Objetivo, restrições e dias de treino ajudam a personalizar sua experiência.</p>
          <Link to="/9fit/ativacao?mode=quick" className="mt-2 inline-block text-sm font-semibold text-primary underline">Fazer ativação rápida</Link>
        </section>
      )}
      {cycleError && (
        <div className="mx-4 mt-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3 flex items-center justify-between gap-3" role="alert">
          <p className="text-xs text-destructive">Não foi possível confirmar seu ciclo agora.</p>
          <button type="button" onClick={() => setCycleRetry((v) => v + 1)} className="text-xs text-primary shrink-0">
            Tentar de novo
          </button>
        </div>
      )}
      <Suspense fallback={null}>
        {showQuickTrain && <QuickTrainModal open onClose={() => setShowQuickTrain(false)} />}
        {showMotivationalQuote && <MotivationalQuoteModal open onClose={() => setShowMotivationalQuote(false)} />}
      </Suspense>
      <BottomNavigation />
    </div>
  );
}
