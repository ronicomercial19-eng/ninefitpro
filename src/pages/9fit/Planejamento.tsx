import { StudentTrainingCycles } from "@/components/students/StudentTrainingCycles";
import { toast } from "sonner";
import { useCallback, useEffect, useRef, useState } from "react";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { ChevronLeft, RefreshCw, Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { PdiRoadmapView } from "@/components/9fit/PdiRoadmapView";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import PlanejamentoPro from "@/components/9fit/PlanejamentoPro";
import { JornadaPeriodizacao } from "@/components/9fit/JornadaPeriodizacao";
import { useAthleteId } from "@/hooks/useAthleteId";
import { useWorkoutOfTheDay } from "@/hooks/useWorkoutOfTheDay";
import { useActivationProgress } from "@/hooks/useActivationProgress";
import {
  loadCarryProjection,
  type ProgressionPoint,
} from "@/services/training/loadProgression";
import { supabase } from "@/integrations/supabase/client";
import { businessDate } from "@/services/dailyContextRules";
import { planningTopic } from "@/services/planningModel";
import { StudentSectionHeader } from "@/components/9fit/StudentSectionHeader";
import { goBackOrHome } from "@/lib/ninefitNavigation";
import { withTimeout } from "@/lib/withTimeout";

/**
 * Planejamento (aluno).
 * A tela em si vive em <PlanejamentoPro /> (dados reais, padrão Nine Pro).
 * Esta página mantém o que já existia: PDI, sincronização com o SmartPeriodizer,
 * evento de ativação `first_plan`, dias programados e linha de próximo treino.
 */
const FIRST_PLAN_KEY = "9fit_first_plan_marked";

export default function NineFitPlanejamento() {
  const navigate = useNavigate();
  const {
    athleteId,
    loading: athleteLoading,
    error: athleteError,
    retry: retryAthlete,
  } = useAthleteId();
  // "Localizando seu perfil…" não pode ser estado final (4.4): passados 8s
  // sem resolver, a tela nomeia a demora e oferece tentar de novo.
  const [athleteSlow, setAthleteSlow] = useState(false);
  useEffect(() => {
    if (!athleteLoading) { setAthleteSlow(false); return; }
    const timer = setTimeout(() => setAthleteSlow(true), 8000);
    return () => clearTimeout(timer);
  }, [athleteLoading]);
  const {
    week: plannedWeek,
    today: workoutToday,
    error: workoutError,
  } = useWorkoutOfTheDay();
  const {
    mark,
    completed,
    loading: activationLoading,
  } = useActivationProgress();
  const [visibleMonth, setVisibleMonth] = useState(() =>
    startOfMonth(new Date(`${businessDate()}T12:00:00`)),
  );
  const marking = useRef<string | null>(null);

  const [scheduledDates, setScheduledDates] = useState<string[]>([]);
  const [points, setPoints] = useState<ProgressionPoint[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  async function syncNow() {
    if (!athleteId) return;
    setSyncing(true);
    setSyncError(null);
    try {
      const { data, error } = await supabase.functions.invoke(
        "smartperiodizer-sync",
        { body: { athlete_id: athleteId } },
      );
      if (
        error ||
        data?.ok !== true ||
        data?.verified !== true ||
        !data?.plan_id
      )
        throw (
          error ||
          new Error(
            data?.error || "A sincronização não confirmou o plano salvo",
          )
        );
      setReloadKey((k) => k + 1);
      toast.success(
        data.mode === "canonical_refresh"
          ? "Planejamento atualizado com os dados da equipe"
          : "Plano sincronizado e confirmado no app",
      );
    } catch (error: any) {
      console.error("[Planejamento] syncNow:", error);
      setReloadKey((k) => k + 1);
      setSyncError(
        `Não foi possível confirmar a sincronização. Confira o plano recarregado antes de continuar. ${error?.message || ""}`,
      );
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    setPoints([]);
    setScheduledDates([]);
    if (!athleteId) return;
    let active = true;

    const refreshProjection = () =>
      loadCarryProjection(athleteId)
        .then((data) => {
          if (active) setPoints(data);
        })
        .catch(() => {
          if (active) {
            setPoints([]);
            toast.error("Não foi possível carregar o histórico de carga");
          }
        });
    refreshProjection();
    window.addEventListener("9fit:workout-updated", refreshProjection);

    const refreshCalendar = async () => {
      let data: { workout_date: string }[] | null = null;
      let error: unknown = null;
      try {
        ({ data, error } = await withTimeout(supabase
          .from("daily_workouts")
          .select("workout_date")
          .eq("athlete_id", athleteId)
          .gte("workout_date", format(startOfMonth(visibleMonth), "yyyy-MM-dd"))
          .lte("workout_date", format(endOfMonth(visibleMonth), "yyyy-MM-dd"))));
      } catch (e) { error = e; }
      if (active) {
        setScheduledDates(error ? [] : (data || []).map((d) => d.workout_date));
        if (error)
          toast.error("Não foi possível carregar os treinos programados");
      }
    };
    void refreshCalendar();

    const channel = supabase
      .channel(
        `planejamento-shell-${athleteId}-${Math.random().toString(36).slice(2, 8)}`,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "daily_workouts",
          filter: `athlete_id=eq.${athleteId}`,
        },
        refreshCalendar,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "workout_executions",
          filter: `athlete_id=eq.${athleteId}`,
        },
        refreshProjection,
      )
      .subscribe();

    return () => {
      active = false;
      window.removeEventListener("9fit:workout-updated", refreshProjection);
      supabase.removeChannel(channel);
    };
  }, [athleteId, visibleMonth, reloadKey]);

  // Treinos programados = daily_workouts do mês + semana planejada (ignorando sessões de fallback)
  const plannedDates = Array.from(
    new Set([
      ...scheduledDates,
      ...plannedWeek.filter((s) => s.source !== "fallback").map((s) => s.date),
    ]),
  );

  // Funil de ativação: marca o primeiro plano visto (uma única vez)
  const handlePlanLoaded = useCallback(
    async (hasPlan: boolean) => {
      if (
        !hasPlan ||
        !athleteId ||
        activationLoading ||
        completed.has("first_plan") ||
        marking.current === athleteId
      )
        return;
      marking.current = athleteId;
      try {
        if (!localStorage.getItem(`${FIRST_PLAN_KEY}:${athleteId}`)) {
          await mark("first_plan");
          window.dispatchEvent(new Event("9fit:activation-updated"));
          localStorage.setItem(`${FIRST_PLAN_KEY}:${athleteId}`, "1");
          // Sem escrita na chave legada sem dono: ela vazava entre contas
          // e nenhum código a lê. A marca válida é a isolada por atleta.
        }
      } catch {
        marking.current = null;
      }
    },
    [athleteId, mark, activationLoading, completed],
  );

  const goRon = (topic: string) =>
    navigate(
      `/9fit/ron?auto=1&context=planning&topic=${encodeURIComponent(planningTopic(topic))}`,
    );

  return (
    <div className="min-h-screen bg-background pb-32 text-foreground">
      <StudentSectionHeader
        kicker="9FIT // PLANEJAMENTO"
        title="Seu planejamento"
        description="Ciclos, sessões e progressão organizados para sua rotina"
        actions={<div className="flex items-center gap-2"><button type="button" onClick={() => goBackOrHome(navigate)} aria-label="Voltar" className="rounded-lg border border-white/10 bg-white/[0.03] p-2 text-muted-foreground transition hover:border-primary/40 hover:text-primary"><ChevronLeft className="h-4 w-4" /></button><button type="button" onClick={syncNow} disabled={syncing || !athleteId} aria-label="Sincronizar periodização" title="Sincronizar" className="rounded-lg border border-primary/25 bg-primary/10 p-2 text-primary transition hover:bg-primary/20 disabled:opacity-50">{syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}</button></div>}
      />

      <PdiRoadmapView />
      {athleteLoading && !athleteSlow && (
        <p className="mx-4 mt-3 text-sm text-muted-foreground" role="status">
          Localizando seu perfil…
        </p>
      )}
      {athleteLoading && athleteSlow && (
        <div className="mx-4 mt-3 rounded-xl border border-border p-3" role="status">
          <p className="text-sm text-muted-foreground">
            A localização do seu perfil está demorando mais que o normal. Isso
            não significa que seu planejamento não exista.
          </p>
          <button type="button" onClick={() => void retryAthlete()} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline">
            Tentar localizar novamente
          </button>
        </div>
      )}
      {athleteError && (
        <div className="mx-4 mt-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3" role="alert">
          <p className="text-sm text-destructive">{athleteError}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Sem o perfil localizado, ciclos e plano não são exibidos — e
            nenhum ciclo é criado automaticamente.
          </p>
          <button type="button" onClick={() => void retryAthlete()} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline">
            Tentar novamente
          </button>
        </div>
      )}
      {!athleteLoading && !athleteError && !athleteId && (
        <div className="mx-4 mt-3 rounded-xl border border-border p-3" role="status">
          <p className="text-sm text-muted-foreground">
            Perfil de atleta ainda não vinculado a esta conta. Quando o
            vínculo existir, ciclos publicados e plano aparecem aqui.
          </p>
          <button type="button" onClick={() => void retryAthlete()} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline">
            Verificar novamente
          </button>
        </div>
      )}
      {workoutError && (
        <p className="mx-4 mt-3 text-sm text-destructive" role="alert">
          {workoutError}
        </p>
      )}

      {syncError && (
        <div className="mx-4 mt-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3 flex items-center justify-between gap-3">
          <p className="text-xs text-destructive">{syncError}</p>
          <button
            onClick={() => void syncNow()}
            className="text-xs text-primary shrink-0"
          >
            Tentar de novo
          </button>
        </div>
      )}

      <div className="px-4 mt-2">
        {athleteId && <JornadaPeriodizacao athleteId={athleteId} />}
        {athleteId && (
          <StudentTrainingCycles
            athleteId={athleteId}
            onHasCycles={handlePlanLoaded}
          />
        )}
        <PlanejamentoPro
          athleteId={athleteId ?? undefined}
          reloadKey={reloadKey}
          plannedDates={plannedDates}
          forca={points}
          onAskRon={goRon}
          onStart={() => navigate("/9fit/train")}
          onPlanLoaded={handlePlanLoaded}
          visibleMonth={visibleMonth}
          onMonthChange={setVisibleMonth}
        />
      </div>

      {workoutToday && (
        <p className="mt-3 text-center text-[11px] text-muted-foreground">
          Próximo treino:{" "}
          {format(new Date(`${workoutToday.date}T12:00:00`), "dd/MM")} •{" "}
          {workoutToday.label}
        </p>
      )}
      <BottomNavigation />
    </div>
  );
}
