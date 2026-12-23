import { HomeAccessLines } from "./HomeAccessLines";
import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import {
  ChartNoAxesCombined,
  Moon,
  Users,
  Layers,
  ChevronRight,
} from "lucide-react";
import { HubCommandDeck } from "./HubCommandDeck";
import { NutritionTodaySummary } from "./NutritionTodaySummary";
const BehavioralHistory = lazy(() => import("./BehavioralHistory").then(module => ({ default: module.BehavioralHistory })));
import { DailyGoalCheckins } from "./DailyGoalCheckins";
import { QuickCheckIn } from "./QuickCheckIn";
import { EmojiCalibrationQuiz } from "./EmojiCalibrationQuiz";


import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { StudentSectionHeader } from "./StudentSectionHeader";
import {
  StudentActionCard,
  StudentBlockTitle,
  StudentDetailGroup,
} from "./StudentExperience";
import { weekRead, type WeeklyCounts } from "./hubWeeklyBrief";
import type { CycleStatus } from "./cycleStatus";
import type { HubScoreStatus } from "@/hooks/useAthleteScores";
import communityImage from "@/assets/images/community_athletes_tribe_1790011163765.jpg";

interface OSDashboardProps {
  name: string;
  syncScore: number | null;
  scoreStatus: HubScoreStatus;
  weekly: WeeklyCounts | null;
  cycleStatus: CycleStatus;
}
export function OSDashboard({
  name,
  syncScore,
  scoreStatus,
  weekly,
  cycleStatus,
}: OSDashboardProps) {
  const [panel, setPanel] = useState<
    "nutrition" | "history" | "recovery" | null
  >(null);

  const planLabel =
    cycleStatus === "active"
      ? "Prescrição disponível"
      : cycleStatus === "none"
      ? "Confira as opções disponíveis"
      : "Prescrição a confirmar";
  return (
    <div className="mx-auto max-w-5xl space-y-8 px-5 pb-8 sm:pt-3">
      <StudentSectionHeader
        flush
        kicker="NINE / INÍCIO"
        title={name ? `${name}, seu dia.` : "Seu dia."}
        description="Seu estado de hoje. Um próximo passo."
        actions={
          <Link
            to="/9fit/profile"
            className="inline-flex min-h-11 items-center rounded-xl border border-white/10 px-3 text-xs text-muted-foreground hover:text-foreground"
          >
            Meu perfil
          </Link>
        }
      />
      <HubCommandDeck
        name={name}
        syncScore={syncScore}
        scoreStatus={scoreStatus}
        weekly={weekly ?? { treinos: 0, nutri: 0, minutos: 0 }}
        weeklyKnown={weekRead(weekly != null, scoreStatus) === "ready"}
        hasPlan={cycleStatus === "active"}
      />
      <section aria-label="Seu caminho no app">
        <StudentBlockTitle
          number="02"
          title="Seu caminho"
          description="Direto ao que você precisa."
        />
        <HomeAccessLines
          onNutrition={() => setPanel("nutrition")}
          planLabel={planLabel}
        />
      </section>
      <StudentDetailGroup
        title="Mais de perto"
        description="Histórico, recuperação e serviços."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <StudentActionCard
            icon={ChartNoAxesCombined}
            title="Histórico"
            description="Dias com treino e alimentação."
            onClick={() => setPanel("history")}
          />
          <StudentActionCard
            icon={Moon}
            title="Recuperação"
            description="Sono, energia e check-in."
            onClick={() => setPanel("recovery")}
          />
          <StudentActionCard
            icon={Layers}
            title="Módulos"
            description="Staff, conteúdos e serviços."
            to="/9fit/modules"
          />
          <StudentActionCard
            icon={ChartNoAxesCombined}
            title="Hub"
            description="Registros e curvas da semana."
            to="/9fit/hub"
          />
        </div>
      </StudentDetailGroup>
      <section
        className="relative isolate overflow-hidden rounded-3xl border border-[#F2F0EC]/10 bg-[#111111]"
        aria-label="Comunidade 9FIT"
      >
        <img
          src={communityImage}
          alt=""
          loading="lazy"
          className="absolute inset-0 -z-10 h-full w-full object-cover opacity-25"
        />
        <div className="absolute inset-0 -z-10 bg-[#090909]/80" />
        <div className="flex flex-wrap items-end justify-between gap-5 p-6 sm:p-8">
          <div className="max-w-md">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E8571A]">
              <Users size={15} aria-hidden="true" />
              NINE / COMUNIDADE
            </p>
            <h2 className="mt-3 text-xl font-semibold text-white">
              Companhia na jornada.
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-white/70">
              Troque experiências. Compartilhe conquistas.
            </p>
          </div>
          <Link
            to="/9fit/community"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/25 bg-black/40 px-4 text-sm text-white hover:border-primary"
          >
            Abrir
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <Dialog
        open={panel !== null}
        onOpenChange={(open) => {
          if (!open) setPanel(null);
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto rounded-3xl">
          <DialogHeader>
            <DialogTitle>
              {panel === "nutrition"
                ? "Alimentação e água"
                : panel === "history"
                ? "Seu histórico de rotina"
                : "Como você está hoje?"}
            </DialogTitle>
            <DialogDescription>
              {panel === "nutrition"
                ? "Plano e registros do dia."
                : panel === "history"
                ? "Registros confirmados. Sem registro não é ausência."
                : "Check-in não é avaliação médica."}
            </DialogDescription>
          </DialogHeader>
          {panel === "nutrition" && <NutritionTodaySummary interactive />}
          {panel === "history" && (
            <>
              <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando histórico…</p>}>
                <BehavioralHistory />
              </Suspense>
              <DailyGoalCheckins />
            </>
          )}
          {panel === "recovery" && (
            <>
              <QuickCheckIn />
              <EmojiCalibrationQuiz onComplete={() => setPanel(null)} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
