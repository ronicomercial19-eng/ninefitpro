import { GymSetup } from '@/components/9fit/GymSetup';
import { TrainingSync } from '@/components/9fit/TrainingSetup';
import { TrainModuleNav } from '@/components/9fit/TrainModuleNav';
import { exerciseSessionPhase } from '@/lib/workoutPhases';
import { OpticStage } from "@/components/9fit/OpticStage";
import type { SessionPhase } from '@/lib/workoutPhases';
import { estimateWorkoutMinutes } from "@/lib/workoutDose";
import { ReadinessCard } from "@/components/9fit/ReadinessCard";
import { withTimeout } from "@/lib/withTimeout";
import {
  activeTrainingOnDate,
  resolveTrainingSources,
} from "@/lib/trainingSources";
import { isExecutableTraining } from "@/lib/executableTraining";
import { isExecutableToday, weekdayKeyOf } from "@/lib/todayPrescription";
import { loadActivitySummary } from "@/services/activitySummary";
import { format } from "date-fns";
import { useState, useEffect, useRef } from "react";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { SkeletonCard } from "@/components/9fit/SkeletonCard";
import { useAthleteId } from "@/hooks/useAthleteId";
import { WorkoutHome } from "@/components/9fit/WorkoutHome";
import { WorkoutOverview } from "@/components/9fit/WorkoutOverview";
import { WorkoutExecution } from "@/components/9fit/WorkoutExecution";
import { DailyProtocol } from "@/components/9fit/DailyProtocol";
import { UpsellBanner } from "@/components/9fit/UpsellBanner";
import { DynamicOffers } from "@/components/9fit/DynamicOffers";
import { QuickTrainModal } from "@/components/9fit/QuickTrainModal";
import { WeeklyTrainingView } from "@/components/9fit/WeeklyTrainingView";
import { useNavigate, useLocation } from "react-router-dom";
import { useRealtimeTable } from "@/hooks/useRealtimeTable";
import { loadResolvedTemplateAssignments } from "@/integrations/templateAssignments";
import {
  Film,
  Dumbbell as DumbIcon,
  Target,
  Calendar,
  Dumbbell,
} from "lucide-react";
import { TrainingAdjustmentBanner } from "@/components/9fit/TrainingAdjustmentBanner";
import { StudentSectionHeader } from "@/components/9fit/StudentSectionHeader";
import { businessDate } from "@/services/dailyContextRules";
import { reportClientError } from '@/lib/clientErrorReport';

interface TrainingAssignment {
  id: string;
  daily_workout_id?: string;
  execution_id?: string;
  training_name: string;
  training_description?: string;
  start_date: string;
  end_date?: string;
  is_active: boolean;
  training_type?: string;
  html_file_url?: string;
  training_data?: any;
}

type WorkoutFlow = "HOME" | "OVERVIEW" | "EXECUTION";

// Explicit time doses take precedence; repetition-based sets retain an estimate.
const estimateMinutes = estimateWorkoutMinutes;

export default function NineFitTrain() {
  const {
    athleteId,
    athleteName,
    loading: athleteLoading,
    error: athleteError,
    retry: retryAthlete,
  } = useAthleteId();
  const navigate = useNavigate();
  const location = useLocation();
  const [trainings, setTrainings] = useState<TrainingAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [prescriptionIssue, setPrescriptionIssue] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [templateWarning, setTemplateWarning] = useState(false);
  const [precisaSyncOnboarding, setPrecisaSyncOnboarding] = useState(false);
  const requests = useRef<{
    training: AbortController | null;
    count: AbortController | null;
  }>({ training: null, count: null });
  const currentAthlete = useRef(athleteId);
  currentAthlete.current = athleteId;
  const [countWarning, setCountWarning] = useState(false);
  const [countAthlete, setCountAthlete] = useState<string | null>(null);
  const [weeklyCompleted, setWeeklyCompleted] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [subTab, setSubTab] = useState<
    "train" | "semana" | "protocol" | "healthflix"
  >("train");
  const [quickOpen, setQuickOpen] = useState(false);
  const [initialPhase, setInitialPhase] = useState<SessionPhase>('preparation');
  const [previousSession, setPreviousSession] = useState<{
    id: string;
    workout_date: string;
    daily_workout_id: string | null;
    assignment_id: string | null;
  } | null>(null);
  const [sessionCheckedFor, setSessionCheckedFor] = useState<string | null>(null);
  const [sessionBusy, setSessionBusy] = useState(false);
  useEffect(() => {
    if (!athleteId) {
      setPreviousSession(null);
      return;
    }
    let active = true;
    let read = 0;
    const refreshOpenSession = () => {
      const current = ++read;
      setSessionCheckedFor(null);
      return supabase
        .from("workout_executions")
        .select("id,workout_date,daily_workout_id,assignment_id")
        .eq("athlete_id", athleteId)
        .eq("status", "in_progress")
        .lte("workout_date", businessDate())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
        .then(({ data, error }) => {
          if (!active || current !== read || error) return;
          setPreviousSession(data);
          setSessionCheckedFor(athleteId);
        });
    };
    void refreshOpenSession();
    window.addEventListener("9fit:open-workout-conflict", refreshOpenSession);
    return () => {
      active = false;
      window.removeEventListener(
        "9fit:open-workout-conflict",
        refreshOpenSession
      );
    };
  }, [athleteId, completedCount]);

  async function handlePreviousSession(resume: boolean) {
    if (!previousSession || !athleteId || sessionBusy) return;
    setSessionBusy(true);
    try {
      if (!resume) {
        if (
          !window.confirm(
            "Encerrar a sessão aberta com as séries que já foram registradas?"
          )
        )
          return;
        const { data, error } = await supabase.rpc(
          "fn_complete_workout_execution",
          { p_execution_id: previousSession.id, p_duration_seconds: 0 }
        );
        if (error || !(data as any)?.ok)
          throw error || new Error("Não foi possível finalizar.");
        toast.info(
          (data as any).completion_valid
            ? "Treino finalizado."
            : "Sessão salva sem entrar nos contadores."
        );
        setPreviousSession(null);
        await fetchCompletedCount(athleteId);
      } else if (previousSession.daily_workout_id) {
        const { data, error } = await (supabase as any)
          .from("daily_workouts")
          .select(
            "id,day_name,workout_date,prescription_issue,changes_json,workout_exercises(exercise_id,exercise_name,exercise_order,sets,reps_range,rest_seconds,tempo,observations,notes,exercises(name,video_url,gif_url))"
          )
          .eq("id", previousSession.daily_workout_id)
          .eq("athlete_id", athleteId)
          .single();
        if (error) throw error;
        if (data.prescription_issue)
          throw new Error(
            "A prescrição precisa de revisão do profissional antes da retomada."
          );
        const resumedTraining = {
          id: data.id,
          daily_workout_id: data.id,
          execution_id: previousSession.id,
          training_name: data.day_name,
          start_date: data.workout_date,
          is_active: true,
          training_type: "structured",
          training_data: {
            exercises: data.workout_exercises
              .sort((a: any, b: any) => a.exercise_order - b.exercise_order)
              .map((e: any) => ({
                exercise_id: e.exercise_id,
                name: e.exercise_name || e.exercises?.name,
                video_url: e.exercises?.video_url,
                gif_url: e.exercises?.gif_url,
                sets: e.sets,
                reps: e.reps_range,
                rest_seconds: e.rest_seconds,
                tempo: e.tempo,
                notes: e.observations?.notes || e.notes,
                session_phase: exerciseSessionPhase(e),
              })),
          },
        };
        if (!isExecutableTraining(resumedTraining))
          throw new Error(
            "A sessão original precisa de exercícios, séries e doses confirmados."
          );
        setSelectedTraining(resumedTraining);
        setFlow("EXECUTION");
      } else {
        let training = trainings.find(
          (item) => item.id === previousSession.assignment_id
        );
        if (!training && previousSession.assignment_id) {
          const { data, error } = await supabase
            .from("student_training_assignments")
            .select("*")
            .eq("id", previousSession.assignment_id)
            .eq("student_id", athleteId)
            .maybeSingle();
          if (error) throw error;
          training = (data ?? undefined) as TrainingAssignment | undefined;
        }
        if (!training)
          throw new Error(
            "A atribuição original não está disponível. Finalize o registro ou fale com seu profissional."
          );
        if (!isExecutableTraining(training))
          throw new Error(
            "A prescrição precisa ser completada pelo profissional."
          );
        setSelectedTraining({ ...training, execution_id: previousSession.id });
        setFlow("EXECUTION");
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível consultar a sessão."
      );
    } finally {
      setSessionBusy(false);
    }
  }
  const initialCalendarDate =
    new URLSearchParams(location.search).get("date") || undefined;

  useEffect(() => {
    setSubTab(
      new URLSearchParams(location.search).get("tab") === "semana" ||
        initialCalendarDate
        ? "semana"
        : "train"
    );
  }, [location.search, initialCalendarDate]);

  useEffect(() => {
    if (new URLSearchParams(location.search).get('quick') === '1') {
      setQuickOpen(true);
      const params = new URLSearchParams(location.search); params.delete('quick');
      navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
    }
  }, [location.search, location.pathname, navigate]);
  // Workout flow state
  const [flow, setFlow] = useState<WorkoutFlow>("HOME");
  const [selectedTraining, setSelectedTraining] =
    useState<TrainingAssignment | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(location.search), assignment = params.get('assignment');
    if (!assignment || loading || athleteLoading || !athleteId) return;
    const owned = trainings.find(item => item.id === assignment);
    if (owned && isExecutableTraining(owned)) {
      setSelectedTraining(owned);
      const requestedPhase = params.get('phase');
      setInitialPhase(requestedPhase === 'training' || requestedPhase === 'recovery' ? requestedPhase : 'preparation');
      setFlow('OVERVIEW');
    } else toast.info('Esta prescrição não está disponível para iniciar hoje. Consulte seu profissional.');
    params.delete('assignment'); params.delete('phase');
    navigate({pathname: location.pathname, search: params.toString()}, {replace: true});
  }, [trainings, loading, athleteLoading, athleteId, location.search, location.pathname, navigate]);

  useEffect(() => {
    if (!athleteLoading && athleteId) {
      setLoading(true);
      fetchTrainings(athleteId);
      fetchCompletedCount(athleteId);
    } else if (!athleteLoading && !athleteId) {
      setLoading(false);
    }
    return () => {
      requests.current.training?.abort();
      requests.current.count?.abort();
    };
  }, [athleteId, athleteLoading]);

  const previousAthlete = useRef<string | null>(null);
  useEffect(() => {
    const changed =
      previousAthlete.current !== null && previousAthlete.current !== athleteId;
    previousAthlete.current = athleteId;
    if (!changed) return;
    setPreviousSession(null);
    setTrainings([]);
    setSelectedTraining(null);
    setFlow("HOME");
    setCountAthlete(null);
    setCompletedCount(0);
    setWeeklyCompleted(0);
    setPrescriptionIssue(false);
    setTemplateWarning(false);
    setPrecisaSyncOnboarding(false);
    setCountWarning(false);
  }, [athleteId]);

  // FIX (bug real 4 — Treino Rápido / Ajuste não entravam no player guiado):
  // QuickTrainModal e AjusteTreino navegam para /9fit/train passando os
  // exercícios via router state (não sessionStorage — Safari em modo
  // privado pode isolar/bloquear storage entre navegações, quebrando esse
  // handoff silenciosamente). Ao chegar aqui com state.quickTraining, abre
  // direto no WorkoutExecution.
  useEffect(() => {
    const quick = (location.state as any)?.quickTraining;
    if (quick && isExecutableTraining(quick)) {
      setSelectedTraining(quick);
      setFlow("EXECUTION");
      // Limpa o state da entrada de histórico para não reabrir em back/forward
      navigate(location.pathname, { replace: true, state: {} });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  // Realtime: novos treinos/atualizações entram sozinhos
  useRealtimeTable(
    {
      table: "student_training_assignments",
      filter: athleteId ? `student_id=eq.${athleteId}` : undefined,
      enabled: !!athleteId,
    },
    () => {
      if (athleteId) {
        fetchTrainings(athleteId);
        fetchCompletedCount(athleteId);
      }
    }
  );
  useRealtimeTable(
    {
      table: "daily_workouts",
      filter: athleteId ? `athlete_id=eq.${athleteId}` : undefined,
      enabled: !!athleteId,
    },
    () => {
      if (athleteId) void fetchTrainings(athleteId);
    }
  );
  useRealtimeTable(
    {
      table: "workout_executions",
      filter: athleteId ? `athlete_id=eq.${athleteId}` : undefined,
      enabled: !!athleteId,
    },
    () => {
      if (athleteId) fetchCompletedCount(athleteId);
    }
  );

  useEffect(() => {
    const refresh = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.syncedAthlete && detail.syncedAthlete !== athleteId) return;
      if (athleteId) {
        void fetchTrainings(athleteId, detail?.syncedAthlete ? detail.status : undefined);
        void fetchCompletedCount(athleteId);
      }
    };
    window.addEventListener("9fit:workout-updated", refresh);
    return () => window.removeEventListener("9fit:workout-updated", refresh);
  }, [athleteId]);

  const fetchTrainings = async (aid: string, syncStatus?: string) => {
    requests.current.training?.abort();
    const controller = new AbortController();
    requests.current.training = controller;
    const alive = () =>
      !controller.signal.aborted && currentAthlete.current === aid;
    try {
      setLoadError(false);
      const today = businessDate();
      // Garante o treino do dia: gera na hora se o cron semanal não rodou.
      // Idempotente: se já existe treino de hoje, só devolve o existente.
      let precisaDados = syncStatus === "precisa_onboarding_e_sync";
      if (!syncStatus) try {
        const { data, error } = await withTimeout(
          supabase.rpc("fn_garantir_treino_do_dia" as never, {
            p_athlete_id: aid, p_data: today,
          } as never).abortSignal(controller.signal)
        );
        precisaDados = !error && (data as { status?: string } | null)?.status === "precisa_onboarding_e_sync";
      } catch {
        // A geração é opcional para consultar prescrições existentes.
      }
      if (!alive()) return;
      setPrecisaSyncOnboarding(precisaDados);
      const sources = await withTimeout(
        resolveTrainingSources<any, any, any>(
          supabase
            .from("student_training_assignments")
            .select("*")
            .eq("student_id", aid)
            .eq("is_active", true)
            .order("created_at", { ascending: false })
            .abortSignal(controller.signal),
          (supabase as any)
            .from("daily_workouts")
            .select(
              "id,day_name,workout_date,prescription_issue,changes_json,workout_exercises(exercise_id,exercise_name,sets,reps_range,rest_seconds,exercise_order,tempo,notes,observations,exercises(name,video_url,gif_url))"
            )
            .eq("athlete_id", aid)
            .eq("workout_date", today)
            .order("created_at", { ascending: false })
            .abortSignal(controller.signal),
          withTimeout(
            loadResolvedTemplateAssignments(aid, undefined, controller.signal)
          )
        )
      );
      if (!alive()) return;
      const valid = sources.assignments.filter(
        (t) =>
          activeTrainingOnDate(t, today) && !t.training_data?.model_delivery_id
      );
      const assigned = sources.templates;
      const dailyRows = sources.daily;
      setTemplateWarning(sources.templatesUnavailable);
      const assignedTrainings: TrainingAssignment[] = assigned
        .filter((item: any) => item.prescription_schema || item.protocol_schema)
        .map((item: any) => ({
          id: item.assignment_id,
          training_name:
            item.content_title || item.content_ref || "Protocolo atribuído",
          training_description: "Atribuído pelo seu professor",
          start_date: today,
          is_active: true,
          training_type: "structured",
          training_data:
            item.prescription_schema || item.protocol_schema || undefined,
        }));
      setPrescriptionIssue(
        (dailyRows || []).some((d: any) => !!d.prescription_issue)
      );
      const dailyTrainings: TrainingAssignment[] = (dailyRows || [])
        .filter(
          (d: any) => !d.prescription_issue && d.workout_exercises?.length
        )
        .map((d: any) => {
          const exercises = [...d.workout_exercises]
            .sort((a: any, b: any) => a.exercise_order - b.exercise_order)
            .map((e: any) => ({
              exercise_id: e.exercise_id,
              name: e.exercise_name || e.exercises?.name,
              sets: e.sets,
              reps: e.reps_range,
              rest_seconds: e.rest_seconds,
              tempo: e.tempo,
              notes: e.observations?.notes || e.notes,
                session_phase: exerciseSessionPhase(e),
              video_url: e.exercises?.video_url,
              gif_url: e.exercises?.gif_url,
            }));
          return {
            id: d.id,
            daily_workout_id: d.id,
            training_name: d.day_name,
            training_description: d.changes_json?.template_name
              ? `Modelo: ${d.changes_json.template_name}`
              : undefined,
            start_date: d.workout_date,
            is_active: true,
            training_type: "structured",
            training_data: {
              exercises,
              estimated_duration: estimateMinutes(exercises),
            },
          };
        });
      setTrainings([
        ...dailyTrainings,
        ...assignedTrainings,
        ...(valid as TrainingAssignment[]),
      ]);
    } catch (error) {
      if (!alive()) return;
      setLoadError(true);
      console.error("[Train] Error:", error);
      reportClientError('train_load', crypto.randomUUID());
      toast.error("Erro ao carregar treinos");
    } finally {
      if (alive()) setLoading(false);
      controller.abort();
    }
  };

  const fetchCompletedCount = async (aid: string) => {
    requests.current.count?.abort();
    const controller = new AbortController();
    requests.current.count = controller;
    const alive = () =>
      !controller.signal.aborted && currentAthlete.current === aid;
    try {
      const activity = await withTimeout(loadActivitySummary(aid, controller.signal), 8000);
      if (!alive()) return;
      setCountAthlete(aid);
      setCompletedCount(activity.total);
      setWeeklyCompleted(activity.week);
      setCountWarning(false);
    } catch {
      if (alive()) setCountWarning(true);
    } finally {
      controller.abort();
    }
  };

  const handleSelectWorkout = (training: TrainingAssignment, phase: SessionPhase = 'preparation') => {
    setInitialPhase(phase);
    if (
      ["html", "link", "periodization"].includes(training.training_type || "")
    ) {
      navigate("/9fit/protocolo");
      return;
    }
    if (!isExecutableTraining(training)) {
      toast.info(
        "Este protocolo ainda não tem exercícios estruturados. Consulte a Biblioteca."
      );
      navigate("/9fit/biblioteca");
      return;
    }
    setSelectedTraining(training);
    setFlow("OVERVIEW");
  };

  const handleStartExecution = () => {
    if (!isExecutableTraining(selectedTraining)) {
      toast.info("A prescrição deste protocolo ainda está sendo preparada.");
      navigate("/9fit/biblioteca");
      return;
    }
    if (
      selectedTraining?.training_type === "link" &&
      selectedTraining.html_file_url
    ) {
      window.open(selectedTraining.html_file_url, "_blank");
      return;
    }
    setFlow("EXECUTION");
  };

  // FIX (aba Semana desconectada do player guiado): WeeklyTrainingView já
  // busca via fn_get_week_workouts os exercícios reais do dia clicado
  // (exercise_id, sets, reps, rest_seconds) — só nunca chegava ao
  // WorkoutExecution. Antes, "Executar" sempre abria trainings[0] (a
  // primeira atribuição da lista), ignorando qual dia da semana foi
  // clicado, e o vídeo de cada exercício abria em nova aba do YouTube em
  // vez do player guiado. Agora montamos uma TrainingAssignment sintética
  // com o training_data.exercises do próprio dia, e vai direto para EXECUTION.
  const handleExecuteWeekDay = (day: any) => {
    const exercises = (day?.exercises || []).map((e: any) => ({
      exercise_id: e.id,
      name: e.name,
      notes: e.notes,
      tempo: e.tempo,
      sets: e.sets,
      reps: e.reps_range || e.reps,
      rest_seconds: e.rest_seconds,
      video_url: e.video_url,
      gif_url: e.gif_url,
    }));

    if (!isExecutableTraining({ training_data: { exercises } })) {
      toast.info(
        "Esta sessão ainda não tem exercícios prescritos. Consulte seu profissional antes de executar."
      );
      return;
    }

    setSelectedTraining({
      id: day.id || `week-${day.date}`,
      daily_workout_id: day.id,
      training_name: day.day_name || "Treino do dia",
      start_date: day.date,
      is_active: true,
      training_type: "structured",
      training_data: {
        exercises,
        estimated_duration: estimateMinutes(exercises),
      },
    });
    setFlow("OVERVIEW");
  };

  const handleFinish = () => {
    setFlow("HOME");
    setSelectedTraining(null);
    if (athleteId) {
      fetchCompletedCount(athleteId);
    }
    navigate("/9fit/progresso?source=train");
  };

  const handleBack = () => {
    if (flow === "EXECUTION") {
      setFlow("OVERVIEW");
    } else if (flow === "OVERVIEW") {
      setFlow("HOME");
      setSelectedTraining(null);
    }
  };

  const directStart = athleteId && sessionCheckedFor === athleteId && !previousSession &&
    !sessionBusy && !loading && !athleteLoading && !loadError && !prescriptionIssue &&
    !templateWarning && flow === "HOME" && subTab === "train"
      ? trainings.find(t => isExecutableTraining(t) && isExecutableToday(t, weekdayKeyOf(businessDate()))) : undefined;

  // Execution mode - fullscreen, no bottom nav
  if (flow === "EXECUTION" && selectedTraining && athleteId) {
    return (
      <WorkoutExecution
        initialPhase={initialPhase}
        training={selectedTraining}
        athleteId={athleteId}
        onFinish={handleFinish}
        onBack={handleBack}
      />
    );
  }

  return (
    <div className="optic-page fitpro-orange min-h-screen bg-background text-neutral-100 pb-[calc(7rem+env(safe-area-inset-bottom))] selection:bg-primary selection:text-black relative">
      <div className="optic-content mx-auto max-w-5xl">
        {previousSession && (
          <section className="mx-4 mt-4 rounded-2xl border border-primary/40 bg-primary/10 p-4 space-y-3">
            <h2 className="font-bold">Sessão aberta · {new Date(`${previousSession.workout_date}T12:00:00`).toLocaleDateString("pt-BR")}</h2>
            <div className="flex gap-3">
              <button
                disabled={sessionBusy}
                className="min-h-11 rounded-xl bg-primary px-4 text-black disabled:opacity-50"
                onClick={() => void handlePreviousSession(true)}
              >
                Retomar
              </button>
              <button
                disabled={sessionBusy}
                className="min-h-11 rounded-xl border border-primary/50 px-4 disabled:opacity-50"
                onClick={() => void handlePreviousSession(false)}
              >
                Encerrar sessão
              </button>
            </div>
          </section>
        )}
        <StudentSectionHeader
          kicker="9FIT // TREINO"
          title={flow === "HOME" ? "Treino" : "Sua sessão"}
          description={
            flow === "HOME"
              ? "Seu ritmo. Sua evolução."
              : "Exercícios e doses."
          }
          actions={
            <button
              type="button"
              onClick={() => navigate("/9fit/move")}
              className="min-h-11 rounded-xl border border-primary/25 bg-primary/15 px-3 py-2 text-xs font-bold uppercase tracking-[0.08em] text-primary transition-colors hover:bg-primary/25"
            >
              Corrida GPS
            </button>
          }
        />

        {athleteId && flow === "HOME" && subTab === "train" && (
          <GymSetup key={athleteId} athleteId={athleteId} />
        )}
        {directStart && (
          <div className="px-4 mb-4 space-y-2">
            <button type="button"
              className="min-h-12 w-full rounded-2xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground"
              onClick={() => {
                setSelectedTraining(directStart);
                setInitialPhase("preparation");
                setFlow("EXECUTION");
              }}>
              Iniciar treino · {directStart.training_name}
            </button>
            <button type="button" className="min-h-11 w-full text-sm underline underline-offset-4"
              onClick={() => handleSelectWorkout(directStart)}>
              Conferir exercícios e fases
            </button>
          </div>
        )}
        {athleteId && flow === "HOME" && (
          <div className="px-4 mb-4">
            <OpticStage id="train-preparation" next={{id:"train-session",label:"Sua sessão"}}>
              <ReadinessCard compact athleteId={athleteId} />
            </OpticStage>
          </div>
        )}
        <div className="px-4 relative z-10">
          <TrainingAdjustmentBanner />
        </div>

        {prescriptionIssue && flow === "HOME" && (
          <div role="alert" className="px-4 mb-4">
            <p className="rounded-xl border border-orange-500 p-4 text-sm">
              O treino automático foi suspenso por uma inconsistência na
              prescrição. Abra a aba Protocolo para ver o que seu coach enviou.
            </p>
          </div>
        )}

        {precisaSyncOnboarding && flow === "HOME" && !loadError && (
          <div role="status" className="px-4 mb-4">
            <p className="rounded-xl border border-primary/30 p-4 text-sm">
              Ainda não dá para montar o treino de hoje: faltam o sync diário
              e/ou o onboarding. Seus treinos já prescritos continuam
              disponíveis.
            </p>
            <TrainingSync />
          </div>
        )}

        {templateWarning && flow === "HOME" && !loadError && (
          <div
            role="status"
            className="px-4 mb-4 rounded-xl border border-primary/30 p-4 text-sm"
          >
            Parte dos protocolos não pôde ser consultada. Os treinos carregados
            continuam disponíveis.{" "}
            <button
              className="underline text-primary"
              onClick={() => {
                if (athleteId) void fetchTrainings(athleteId);
              }}
            >
              Tentar novamente
            </button>
          </div>
        )}
        {countWarning && flow === "HOME" && !loadError && (
          <div role="status" className="px-4 mb-4">
            <p className="rounded-xl border border-primary/40 bg-primary/10 p-4 text-sm">
              Os contadores de sessões não foram confirmados. O treino do dia
              continua disponível.
              <button
                type="button"
                className="ml-2 font-semibold text-primary"
                onClick={() => athleteId && void fetchCompletedCount(athleteId)}
              >
                Tentar de novo
              </button>
            </p>
          </div>
        )}

        {flow === 'HOME' && <div id="train-session" className="px-4"><TrainModuleNav active={subTab} onQuick={() => setQuickOpen(true)} /></div>}

        <div className="px-4 relative z-10">
          {loading || athleteLoading ? (
            <div className="space-y-3">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : athleteError ? (
            <div className="rounded-xl border border-destructive/30 bg-dark-900 p-6 text-center">
              <Dumbbell className="w-6 h-6 text-destructive mx-auto mb-2" />
              <p className="text-sm text-neutral-300">{athleteError}</p>
              <button
                type="button"
                onClick={() => void retryAthlete()}
                className="mt-3 mr-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
              >
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={() => navigate("/9fit/profile")}
                className="mt-3 rounded-lg border border-primary/40 bg-primary/10 px-4 py-2 text-xs font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
              >
                Ir para o perfil
              </button>
            </div>
          ) : loadError ? (
            <div className="rounded-xl border border-destructive/30 bg-dark-900 p-6 text-center">
              <Dumbbell className="w-6 h-6 text-destructive mx-auto mb-2" />
              <p className="text-sm text-neutral-300">
                Não foi possível carregar seus treinos.
              </p>
              <button
                type="button"
                onClick={() => athleteId && fetchTrainings(athleteId)}
                className="mt-3 rounded-lg border border-primary/40 bg-primary/10 px-4 py-2 text-xs font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
              >
                Tentar novamente
              </button>
            </div>
          ) : flow === "OVERVIEW" && selectedTraining ? (
            <WorkoutOverview
              training={selectedTraining}
              onBack={handleBack}
              onStart={handleStartExecution}
            />
          ) : subTab === "protocol" ? (
            <DailyProtocol />
          ) : subTab === "semana" && athleteId ? (
            <WeeklyTrainingView
              athleteId={athleteId}
              onExecuteToday={handleExecuteWeekDay}
              initialDate={initialCalendarDate}
            />
          ) : (
            <>
              <WorkoutHome
                trainings={trainings}
                athleteName={athleteName || "Atleta"}
                completedCount={completedCount}
                weeklyCompleted={weeklyCompleted}
                countsKnown={countAthlete === athleteId && !countWarning}
                onSelectWorkout={handleSelectWorkout}
                onStartQuick={() => setQuickOpen(true)}
              />
            </>
          )}
          <QuickTrainModal
            open={quickOpen}
            onClose={() => setQuickOpen(false)}
          />

          {flow === "HOME" && (
            <div className="mt-8 space-y-6">
              <details className="rounded-2xl border border-white/10 p-4">
                <summary className="min-h-11 cursor-pointer text-sm text-muted-foreground">
                  Planos e opções adicionais
                </summary>{" "}
                {/* Oferta secundária, após a sessão */}
                <div className="px-4 mb-3 relative z-10">
                  <UpsellBanner
                    context="feature_locked"
                    storageKey="train_top"
                    variant="cyan"
                    headline="Organize seus treinos e acompanhe sua evolução no 9FIT PRO"
                    cta="Conhecer a assinatura"
                  />
                </div>
                <DynamicOffers category="training" compact />
              </details>
            </div>
          )}
        </div>
      </div>
      <BottomNavigation />
    </div>
  );
}
