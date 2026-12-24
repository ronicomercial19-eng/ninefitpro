import { studentFirstName } from "@/lib/studentGreeting";
import { OpticStage } from "@/components/9fit/OpticStage";
import { useSyncScore } from "@/hooks/useSyncScore";
import { StudentSectionHeader } from "@/components/9fit/StudentSectionHeader";
import { StudentDetailGroup } from "@/components/9fit/StudentExperience";
import { RecordMeaning } from "@/components/9fit/RecordMeaning";
import { HubQuickRecords } from "@/components/9fit/HubQuickRecords";
import { reportClientError } from '@/lib/clientErrorReport';

import { withTimeout } from "@/lib/withTimeout";
import { lazy, Suspense, useEffect, useState, useRef } from "react";


import { useAuth } from "@/contexts/AuthContext";
import { useAthleteId } from "@/hooks/useAthleteId";
import { supabase } from "@/integrations/supabase/client";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { HeroSyncSection } from "@/components/9fit/HeroSyncSection";
import { HubRonCard } from "@/components/9fit/HubRonCard";
import { useUserState } from "@/hooks/useUserState";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronDown, ClipboardCheck, Layers, LayoutGrid, Trophy } from "lucide-react";
import { useRealtimeTable } from "@/hooks/useRealtimeTable";
import { useAthleteScores } from "@/hooks/useAthleteScores";
import { useOnboardingCheck } from "@/hooks/useOnboardingCheck";
import { WeeklyRecapPrompt } from "@/components/9fit/WeeklyRecapPrompt";
import { type CycleStatus } from "@/components/9fit/cycleStatus";
import { hubFactLabel } from "@/components/9fit/hubWeeklyBrief";
import {
  hubFocusNotice,
  libraryAfterRead,
  planAfterRead,
  type ConfirmedLibrary,
  type ConfirmedPlan,
} from "@/components/9fit/hubFocusRead";
import {
  IDENTITY_COPY,
  identityNotice,
} from "@/components/9fit/identityNotice";

const SyncScoreDiagnosisModal = lazy(() =>
  import("@/components/9fit/SyncScoreDiagnosisModal").then((module) => ({
    default: module.SyncScoreDiagnosisModal,
  }))
);

const FitOSConsoleDock = lazy(() =>
  import("@/components/9fit/FitOSConsoleDock").then((module) => ({ default: module.FitOSConsoleDock }))
);
const HubModules = lazy(() =>
  import("@/components/9fit/EcosystemGrid").then(({ EcosystemGrid }) => ({ default: EcosystemGrid }))
);
const HubSequentialCarousel = lazy(() =>
  import("@/components/9fit/HubSequentialCarousel").then((module) => ({ default: module.HubSequentialCarousel }))
);

export default function NineFitHub() {
  const { user, profile } = useAuth();
  const {
    athleteId,
    athleteName,
    loading: athleteLoading,
    error: identityError,
    retry: retryIdentity,
  } = useAthleteId();

  const { invalidate } = useUserState();
  const [showDiagnosis, setShowDiagnosis] = useState(false);
  // Deep link de push (?registro=agua|refeicao|mente|sync): abre já no
  // registro de 1 toque e marca o push agendado como lido (engajamento
  // do anti-spam não pode contar clique como ignorado).
  const [searchParams, setSearchParams] = useSearchParams();
  const registro = searchParams.get("registro");
  const [pushFocus] = useState<"agua" | "refeicao" | "mente" | undefined>(() =>
    registro === "agua" || registro === "refeicao" || registro === "mente"
      ? registro : undefined);
  useEffect(() => {
    if (!registro || !user?.id) return;
    void supabase.from("notifications").update({ is_read: true })
      .eq("user_id", user.id).eq("is_read", false)
      .like("event_type", "push_schedule:%");
    const timer = window.setTimeout(() => {
      document.getElementById("hub-records")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      const next = new URLSearchParams(searchParams);
      next.delete("registro");
      setSearchParams(next, { replace: true });
    }, 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registro, user?.id]);
  // Caixa de módulos recolhida por padrão (pedido Roni 23/dez): só abre
  // com clique no botão. Recolher não esconde função — ativar, nunca esconder.
  const [modulesOpen, setModulesOpen] = useState(false);
  const [modulesOpened, setModulesOpened] = useState(false);
  const { data: liveScores, status: snapshotStatus, refresh: refreshScores } =
    useAthleteScores(athleteId);
  const {
    routine,
    status: scoreStatus,
    context: syncContext,
    refresh: refreshSync,
  } = useSyncScore(athleteId);
  useOnboardingCheck(); // Auto-ativa Prime aos 7 dias

  const [protocolCount, setProtocolCount] = useState(0);
  const [libraryStatus, setLibraryStatus] = useState<
    "loading" | "ready" | "unavailable"
  >("loading");
  const [performancePlanTitle, setPerformancePlanTitle] = useState<
    string | null
  >(null);
  const [cycleStatus, setCycleStatus] = useState<CycleStatus>("loading");
  const [hubLoading, setHubLoading] = useState(true);
  const hubRequest = useRef(0);
  const [hubError, setHubError] = useState<string | null>(null);
  const confirmedPlan = useRef<ConfirmedPlan | null>(null);
  const confirmedLibrary = useRef<ConfirmedLibrary | null>(null);

  const breakdown = {
    treino: liveScores?.dimensions.treino.value ?? null,
    nutri: liveScores?.dimensions.nutri.value ?? null,
    sono: liveScores?.dimensions.sono.value ?? null,
    mob: liveScores?.dimensions.mob.value ?? null,
    hidr: liveScores?.dimensions.hidr.value ?? null,
  };
  const weekly = liveScores?.weekly ?? null;
  const scoresKnown = liveScores != null;

  // A checklist de ativação saiu do Hub: agora vive em Perfil > Meu app > Ativações
  // (src/pages/9fit/Ativacao.tsx), que carrega vw_hub_status por conta própria.
  const loadHubData = async () => {
    const request = ++hubRequest.current;
    if (!athleteId) {
      confirmedPlan.current = null;
      confirmedLibrary.current = null;
      setHubLoading(athleteLoading);
      setPerformancePlanTitle(null);
      setCycleStatus(athleteLoading ? "loading" : "unavailable");
      setProtocolCount(0);
      setLibraryStatus(athleteLoading ? "loading" : "unavailable");
      return;
    }
    if (confirmedPlan.current?.athleteId !== athleteId) {
      confirmedPlan.current = null;
      setPerformancePlanTitle(null);
      setCycleStatus("loading");
    }
    if (confirmedLibrary.current?.athleteId !== athleteId) {
      confirmedLibrary.current = null;
      setProtocolCount(0);
      setLibraryStatus("loading");
    }
    setHubLoading(true);
    setHubError(null);
    const applyRead = (planFailed: boolean, title: string | null, libraryFailed: boolean, count: number) => {
      const plan = planAfterRead(confirmedPlan.current, athleteId, planFailed, title);
      const library = libraryAfterRead(confirmedLibrary.current, athleteId, libraryFailed, count);
      confirmedPlan.current = plan.confirmed;
      confirmedLibrary.current = library.confirmed;
      setPerformancePlanTitle(plan.title);
      setCycleStatus(plan.status);
      setProtocolCount(library.count);
      setLibraryStatus(library.status);
      setHubError(hubFocusNotice({
        planFailed,
        libraryFailed,
        planStale: plan.stale,
        libraryStale: library.stale,
      }));
    };
    try {
      const [performanceResult, libraryResult] = await withTimeout(
        Promise.all([
          supabase
            .from("vw_fitpro_performance_overview" as any)
            .select("plan_title")
            .eq("athlete_id", athleteId)
            .maybeSingle(),
          supabase
            .from("student_library_assignments")
            .select("id", { count: "exact", head: true })
            .eq("athlete_id", athleteId)
            .is("completed_at", null),
        ])
      );
      if (request !== hubRequest.current) return;

      const title = performanceResult.error
        ? null
        : (performanceResult.data as { plan_title?: string | null } | null)?.plan_title || null;
      applyRead(
        !!performanceResult.error,
        title,
        !!libraryResult.error,
        libraryResult.count || 0,
      );
    } catch {
      if (request === hubRequest.current) {
        applyRead(true, null, true, 0);
        reportClientError('hub_focus', crypto.randomUUID());
      }
    } finally {
      if (request === hubRequest.current) setHubLoading(false);
    }
  };

  useEffect(() => {
    void loadHubData();
    return () => {
      ++hubRequest.current;
    };
  }, [athleteId, user?.id, athleteLoading]);

  useRealtimeTable(
    {
      table: "athletes",
      filter: athleteId ? `id=eq.${athleteId}` : undefined,
      enabled: !!athleteId,
    },
    () => loadHubData()
  );

  useEffect(() => {
    const onComplete = () => {
      invalidate();
      void loadHubData();
    };
    window.addEventListener("9fit:protocol_completed", onComplete);
    window.addEventListener("9fit:sync_updated", onComplete);
    return () => {
      window.removeEventListener("9fit:protocol_completed", onComplete);
      window.removeEventListener("9fit:sync_updated", onComplete);
    };
  }, [invalidate]);

  const name = studentFirstName(athleteName, profile?.full_name);
  const fichaNotice = identityNotice(athleteLoading, athleteId, identityError);
  const snapshotReadStatus = athleteLoading ? "loading" : snapshotStatus;
  const weightLabel = hubFactLabel(
    scoresKnown,
    snapshotReadStatus,
    liveScores?.weight.value == null ? null : `${liveScores.weight.value} kg`,
    "Não registrado"
  );
  const streakLabel = hubFactLabel(
    scoresKnown,
    snapshotReadStatus,
    scoresKnown ? `${liveScores?.streak ?? 0} dias` : null,
    "0 dias"
  );
  const engagementLabel = hubFactLabel(
    scoresKnown,
    snapshotReadStatus,
    liveScores?.engagement.value == null
      ? null
      : `${liveScores.engagement.value}/100`,
    "Sem leitura"
  );

  return (
    <div className="optic-page min-h-screen bg-background pb-28">
      <WeeklyRecapPrompt />
      {fichaNotice === "unlinked" && (
        <p className="mx-4 mt-3 rounded-xl border border-border p-4 text-sm">
          {IDENTITY_COPY.unlinked}
        </p>
      )}
      {fichaNotice === "unread" && (
        <div className="mx-4 mt-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3 flex items-center justify-between gap-3">
          <p className="text-xs text-destructive">{IDENTITY_COPY.unread}</p>
          <button
            onClick={() => void retryIdentity()}
            className="text-xs text-primary shrink-0"
          >
            Tentar de novo
          </button>
        </div>
      )}
      <div className="min-h-7 px-4 pt-2 text-[11px] text-muted-foreground" role="status">
        {hubLoading && cycleStatus === "loading" && libraryStatus === "loading" ? "Carregando seus dados…" : null}
      </div>
      {hubError && (
        <div className="mx-4 mt-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3 flex items-center justify-between gap-3">
          <p className="text-xs text-destructive">{hubError}</p>
          <button
            onClick={() => void loadHubData()}
            className="text-xs text-primary shrink-0"
          >
            Tentar de novo
          </button>
        </div>
      )}

      <div
        className="optic-content mx-auto w-full max-w-5xl space-y-8 px-5"
      >
        <StudentSectionHeader
          flush
          kicker="9FIT / HUB"
          title="Sua rotina ganha forma."
          actions={
            <Link
              to="/9fit/progresso"
              className="inline-flex min-h-11 items-center rounded-xl border border-white/10 px-3 text-xs text-muted-foreground"
            >
              Evolução
            </Link>
          }
        />
        <div id="ecosystem-grid" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold tracking-tight">Módulos</h2>
            <a href="#hub-sync" className="ml-auto inline-flex min-h-11 items-center px-2 text-sm text-muted-foreground">
              Ir ao Sync
            </a>
            <Link to="/9fit/modules?view=grid" className="inline-flex min-h-11 items-center text-sm text-primary">
              Ver em grade
            </Link>
          </div>
          {/* Entradas do aluno em 1 toque, sem abrir o painel: o painel
              continua recolhido como pedido em 23/dez; a faixa só expõe
              as 3 rotas vivas que não apareciam para o aluno. */}
          <nav aria-label="Entradas rápidas do aluno" className="grid grid-cols-3 gap-2">
            {[
              { to: "/9fit/social", name: "Ranking", state: "XP e nível dos alunos", action: "Ver ranking", Icon: Trophy },
              { to: "/9fit/collections", name: "Coleções", state: "Programas no app", action: "Ver coleções", Icon: Layers },
              { to: "/9fit/pos-treino", name: "Pós-treino", state: "Resposta ao treino", action: "Registrar pós-treino", Icon: ClipboardCheck },
            ].map(({ to, name, state, action, Icon }) => (
              <Link
                key={to}
                to={to}
                aria-label={action}
                className="flex min-h-20 flex-col justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.02] px-3 py-3 text-left transition-colors hover:border-primary/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                  <Icon size={16} aria-hidden="true" className="shrink-0 text-primary" />
                  {name}
                </span>
                <span className="block text-[11px] leading-tight text-muted-foreground">{state}</span>
              </Link>
            ))}
          </nav>
          <button
            type="button"
            aria-expanded={modulesOpen}
            aria-controls="hub-modules-panel"
            onClick={() => {
              setModulesOpened(true);
              setModulesOpen((value) => !value);
            }}
            className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3 text-left transition-colors hover:border-primary/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-primary/20 bg-primary/[0.08] text-primary">
              <LayoutGrid size={19} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">
                {modulesOpen ? "Recolher módulos" : "Abrir módulos"}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Staff, Planejamento, Prime Pass, Ajuste, Biblioteca, RON e os demais — toque para {modulesOpen ? "recolher" : "ver"}.
              </span>
            </span>
            <ChevronDown
              size={19}
              aria-hidden="true"
              className={`shrink-0 text-muted-foreground transition-transform ${modulesOpen ? "rotate-180" : ""}`}
            />
          </button>
          <div id="hub-modules-panel" hidden={!modulesOpen}>
            {modulesOpened && (
              <Suspense fallback={<div role="status" className="min-h-[38rem] rounded-3xl bg-card p-5">Carregando módulos…</div>}>
                <HubModules showHeader={false} showAll variant="hologram" />
              </Suspense>
            )}
          </div>
        </div>
        <OpticStage
          id="hub-sync"
          next={{ id: "hub-records", label: "Registre seu dia" }}
        >
          <div className="relative">
            <HeroSyncSection
              name={name}
              syncScore={routine.value}
              scoreStatus={scoreStatus}
              breakdown={breakdown}
              routinePillars
              onDiagnosis={() => setShowDiagnosis(true)}
              lastUpdate={syncContext?.generated_at}
              onRefresh={() => {
                void refreshSync();
                void refreshScores();
              }}
            />
          </div>
        </OpticStage>
        <OpticStage
          id="hub-records"
          next={{ id: "hub-support", label: "Seu acompanhamento" }}
        >
          {athleteId && user?.id && (
            <HubQuickRecords
              key={athleteId}
              athleteId={athleteId}
              userId={user.id}
              initialFocus={pushFocus}
            />
          )}
          {scoreStatus === "available" && (
            <RecordMeaning context={syncContext} />
          )}
        </OpticStage>
        <div id="ecosystem-grid" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">NINE / MÓDULOS</p>
              <h2 className="mt-1 text-lg font-semibold tracking-tight">Módulos</h2>
            </div>
            <a href="#hub-sync" className="ml-auto inline-flex min-h-11 items-center px-2 text-sm text-muted-foreground">
              Ir ao Sync
            </a>
            <Link to="/9fit/modules?view=grid" className="inline-flex min-h-11 items-center text-sm font-semibold uppercase tracking-[0.08em] text-primary">
              Ver em grade ↗
            </Link>
          </div>
          <button
            type="button"
            aria-expanded={modulesOpen}
            aria-controls="hub-modules-panel"
            onClick={() => {
              setModulesOpened(true);
              setModulesOpen((value) => !value);
            }}
            className="flex min-h-14 w-full items-center gap-3 rounded-3xl border border-foreground/[0.08] border-t-[hsl(var(--champagne))]/50 bg-card px-5 py-4 text-left transition-colors hover:border-foreground/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-foreground/15 text-foreground/70">
              <LayoutGrid size={19} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">
                {modulesOpen ? "Recolher módulos" : "Abrir módulos"}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Staff, Planejamento, Prime Pass, RON e os demais.
              </span>
            </span>
            <ChevronDown
              size={19}
              aria-hidden="true"
              className={`shrink-0 text-muted-foreground transition-transform ${modulesOpen ? "rotate-180" : ""}`}
            />
          </button>
          <div id="hub-modules-panel" hidden={!modulesOpen}>
            {modulesOpened && (
              <Suspense fallback={<div role="status" className="min-h-[38rem] rounded-3xl bg-card p-5">Carregando módulos…</div>}>
                <HubModules showHeader={false} showAll variant="hologram" />
              </Suspense>
            )}
          </div>
        </div>
        {showDiagnosis && <Suspense fallback={null}><SyncScoreDiagnosisModal
          context={syncContext}
          open={showDiagnosis}
          onClose={() => setShowDiagnosis(false)}
          score={routine.value}
          routine={routine}
          status={scoreStatus}
          breakdown={breakdown}
        /></Suspense>}

        <OpticStage id="hub-support">
          <div>
            <HubRonCard
              syncScore={routine.value}
              scoreStatus={scoreStatus}
              name={name}
            />
          </div>
          <StudentDetailGroup
            title="Outros dados da sua rotina"
          >
            <div
              className="flex flex-wrap gap-x-6 gap-y-2 border-t border-foreground/[0.08] pt-3 text-xs text-muted-foreground"
              aria-label="Resumo do perfil e da rotina"
            >
              <span>Peso <strong className="font-[Georgia,serif] text-base font-normal text-foreground">{weightLabel}</strong></span>
              <span>Sequência <strong className="font-[Georgia,serif] text-base font-normal text-foreground">{streakLabel}</strong></span>
              <span>Engajamento <strong className="font-[Georgia,serif] text-base font-normal text-foreground">{engagementLabel}</strong></span>
            </div>
          </StudentDetailGroup>

          <StudentDetailGroup
            title="Seu espaço 9FIT"
            deferContent
          >
            <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Carregando…</p>}><FitOSConsoleDock
              weekly={weekly}
              scoreStatus={snapshotReadStatus}
              liveScoresVitals={liveScores?.vitals}
              invalidateUserState={invalidate}
              performancePlanTitle={performancePlanTitle}
              cycleStatus={cycleStatus}
              libraryStatus={libraryStatus}
              breakdown={breakdown}
              protocolCount={protocolCount}
            /></Suspense>
          </StudentDetailGroup>

          <StudentDetailGroup
            title="Explorar novidades"
            deferContent
          >
            <Suspense fallback={<div role="status" className="h-56 text-sm text-muted-foreground">Carregando…</div>}>
              <HubSequentialCarousel />
            </Suspense>
          </StudentDetailGroup>
        </OpticStage>
      </div>

      <BottomNavigation />
    </div>
  );
}
