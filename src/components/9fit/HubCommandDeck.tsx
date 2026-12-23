import { RecordMeaning } from "./RecordMeaning";
import { readFailure } from "@/lib/readFailure";
import { motion } from "framer-motion";
import {
  Annoyed,
  ArrowUpRight,
  Brain,
  CheckCircle2,
  Compass,
  Dumbbell,
  Frown,
  Laugh,
  Meh,
  Smile,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { HubScoreStatus } from "@/hooks/useAthleteScores";
import { homeWeekMetrics } from "./hubWeeklyBrief";
import { useState } from "react";
import { useDailyContext } from "@/hooks/useDailyContext";
import {
  businessDate,
  dayProgress,
  selectDayCommand,
} from "@/services/dailyContext";
import { EmojiCalibrationQuiz } from "./EmojiCalibrationQuiz";
import { PDIWizard } from "./PDIWizard";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAthleteId } from "@/hooks/useAthleteId";
import { toast } from "sonner";

interface Props {
  name: string;
  syncScore: number | null;
  scoreStatus: HubScoreStatus;
  weekly: { treinos: number; nutri: number; minutos: number };
  weeklyKnown?: boolean;
  hasPlan: boolean;
}

export function HubCommandDeck({
  syncScore,
  scoreStatus,
  weekly,
  weeklyKnown = true,
}: Props) {
  const navigate = useNavigate();
  const context = useDailyContext();
  const { athleteId } = useAthleteId();
  const [modal, setModal] = useState<
    "calibration" | "profile" | "review" | null
  >(null);
  const [saving, setSaving] = useState(false);
  const current =
    !context.isError && context.data?.date === businessDate()
      ? context.data
      : null;
  const command = current ? selectDayCommand(current) : null;
  const progress = current ? dayProgress(current) : null;
  const weekMetrics = homeWeekMetrics(weekly, current?.today.workout_in_progress === true);
  const scoreReady =
    !!current?.calibration.complete &&
    !context.isError &&
    typeof syncScore === "number" &&
    ["available", "stale", "offline"].includes(scoreStatus);
  const PrimaryIcon =
    command?.key === "training"
      ? Dumbbell
      : command?.key === "calibration"
      ? CheckCircle2
      : Compass;
  const headline =
    command?.title ||
    (context.isError
      ? "Não consegui ler seu dia."
      : "Lendo seus registros de hoje…");
  const failure = context.isError
    ? readFailure(context.error, context.online)
    : null;
  const primaryLabel = failure?.action || command?.label || "Atualizando…";
  const act = () => {
    if (failure?.kind === "auth") {
      navigate("/login");
      return;
    }
    if (!command) {
      void context.refetch();
      return;
    }
    if (command.route) navigate(command.route);
    else if (["calibration", "profile", "review"].includes(command.key))
      setModal(command.key as "calibration" | "profile" | "review");
  };
  const record = async (patch: {
    rating?: number;
    training_choice?: string;
  }) => {
    if (!athleteId || saving) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("athlete_day_reviews" as any)
        .upsert(
          {
            athlete_id: athleteId,
            review_date: businessDate(),
            updated_at: new Date().toISOString(),
            ...patch,
          },
          { onConflict: "athlete_id,review_date" }
        );
      if (error) throw error;
      window.dispatchEvent(new Event("9fit:day-reviewed"));
      setModal(null);
      toast.success(
        patch.rating
          ? "Balanço registrado"
          : "Descanso registrado para hoje. Sua prescrição foi preservada."
      );
    } catch {
      toast.error("Não foi possível salvar. Tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="w-full" aria-label="Seu próximo passo">
      <div className="relative overflow-hidden rounded-3xl border border-primary/25 bg-background bg-[radial-gradient(ellipse_at_top_right,rgba(239,122,69,0.16),transparent_65%)] p-5 sm:p-7 transition-all">
        <svg
          aria-hidden="true"
          viewBox="0 0 220 220"
          className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 text-primary/[0.07]"
        >
          <circle cx="110" cy="110" r="100" fill="none" stroke="currentColor" />
          <circle cx="110" cy="110" r="72" fill="none" stroke="currentColor" />
          <path d="M110 0v220M0 110h220" stroke="currentColor" />
        </svg>
        <div className="relative">
          {/* Header do Card */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-md border border-primary/25 bg-primary/12">
                <Compass
                  strokeWidth={1.75}
                  className="h-3 w-3 text-primary"
                />
              </span>
              <span className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-primary">
                Seu próximo passo
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className={`h-1.5 w-1.5 rounded-full bg-[hsl(var(--neon-cyan))] ${
                  scoreReady ? "" : "animate-pulse opacity-70"
                }`}
              />
              <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-white/45 font-medium">
                {context.isError
                  ? "LEITURA INDISPONÍVEL"
                  : scoreReady
                  ? scoreStatus === "available"
                    ? "LEITURA DO DIA"
                    : "ÚLTIMA LEITURA"
                  : "CHECK-IN PENDENTE"}
              </span>
            </div>
          </div>

          {/* Grid Principal: Chamada + Dial Compacto */}
          <div className="mt-6 grid grid-cols-[minmax(0,1fr)_72px] sm:grid-cols-[minmax(0,1fr)_104px] items-center gap-3 sm:gap-6">
            <div>
              <h2 className="text-xl sm:text-3xl font-semibold tracking-tight text-white leading-tight font-display">
                {headline}
              </h2>
              <p className="mt-3 max-w-lg text-sm text-white/65 leading-relaxed">
                {failure?.message ||
                  command?.description ||
                  "A próxima ação depende dos seus registros confirmados."}
              </p>
            </div>
            <SyncDial score={scoreReady ? Math.round(syncScore!) : null} />
          </div>

          {/* Botão de Ação Primária */}
          <button
            type="button"
            onClick={act}
            disabled={!context.online || context.isFetching}
            className="mt-5 flex min-h-12 w-full items-center justify-between gap-2.5 rounded-2xl bg-primary hover:bg-primary/90 px-3.5 py-3 text-left text-sm font-semibold tracking-wide text-card shadow-[0_8px_24px_rgba(239,122,69,0.25)] transition-all active:scale-[0.99]"
          >
            <span className="flex items-center gap-2">
              <PrimaryIcon strokeWidth={1.75} className="h-4 w-4" />
              <span>{primaryLabel}</span>
            </span>
            <ArrowUpRight strokeWidth={1.75} className="h-3.5 w-3.5" />
          </button>
          {progress && (
            <p className="mt-2 text-xs text-white/65" aria-live="polite">
              {progress.completed}/{progress.total} registros da jornada
              disponíveis ·{" "}
              {current?.today.rest_day ? "Descanso registrado" : "No seu ritmo"}
            </p>
          )}
          {(command?.key === "training" || command?.key === "safety") && (
            <button
              type="button"
              disabled={saving || !navigator.onLine}
              onClick={() => void record({ training_choice: "rest" })}
              className="mt-2 min-h-11 text-xs text-white/65 underline"
            >
              Hoje vou descansar
            </button>
          )}
          {context.isError && (
            <p role="alert" className="mt-2 text-xs text-amber-400">
              {failure?.message}
            </p>
          )}
          {!context.online && (
            <p role="status" className="mt-2 text-xs text-amber-400">
              Sem conexão. Seus últimos registros ficam visíveis; reconecte para
              continuar.
            </p>
          )}

          {/* Métricas Semanais */}
          {!context.isError && weeklyKnown && (
            <>
              <div
                className="mt-5 grid grid-cols-3 gap-2"
                aria-label="Registros confirmados nesta semana"
              >
                <CommandMetric
                  label="Treinos"
                  value={weekMetrics.treinos.value}
                  suffix={weekMetrics.treinos.suffix}
                />
                <CommandMetric
                  label="Minutos"
                  value={weekMetrics.minutos.value}
                  suffix={weekMetrics.minutos.suffix}
                />
                <CommandMetric
                  label="Nutrição"
                  value={String(weekly.nutri)}
                  suffix="registros"
                />
              </div>
              {weekMetrics.note && (
                <p className="mt-2 text-xs text-white/65" aria-live="polite">
                  {weekMetrics.note}
                </p>
              )}
            </>
          )}
          {/* Ações Secundárias Compactas */}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => navigate("/9fit/ron?context=hub_command")}
              className="flex items-center justify-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.06] min-h-11 px-3 py-2.5 text-xs font-medium text-white/65 hover:text-white transition-colors"
            >
              <Brain strokeWidth={1.75} className="h-4 w-4 text-primary" />
              <span>Perguntar ao RON</span>
            </button>
            <button
              type="button"
              onClick={() => setModal("calibration")}
              className="flex items-center justify-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.06] min-h-11 px-3 py-2.5 text-xs font-medium text-white/65 hover:text-white transition-colors"
            >
              <CheckCircle2
                strokeWidth={1.75}
                className="h-4 w-4 text-primary"
              />
              <span>Como estou hoje</span>
            </button>
          </div>
        </div>
      </div>
      <RecordMeaning context={current} />
      <PDIWizard open={modal === "profile"} onClose={() => setModal(null)} />
      <Dialog
        open={modal === "calibration" || modal === "review"}
        onOpenChange={(open) => {
          if (!open) setModal(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {modal === "review" ? "Como foi seu dia?" : "Calibração diária"}
            </DialogTitle>
            <DialogDescription>
              {modal === "review"
                ? "Um balanço da sua rotina, separado dos sinais ao acordar."
                : "Cinco sinais declarados para orientar o dia."}
            </DialogDescription>
          </DialogHeader>
          {modal === "calibration" && (
            <EmojiCalibrationQuiz onComplete={() => setModal(null)} />
          )}
          {modal === "review" && (
            <div className="grid grid-cols-5 gap-2">
              {[Frown, Annoyed, Meh, Smile, Laugh].map((FaceIcon, i) => (
                <button
                  key={["Péssimo", "Ruim", "Regular", "Bom", "Ótimo"][i]}
                  aria-label={["Péssimo", "Ruim", "Regular", "Bom", "Ótimo"][i]}
                  disabled={saving}
                  onClick={() => void record({ rating: i + 1 })}
                  className="rounded-xl border border-white/10 py-3"
                >
                  <FaceIcon strokeWidth={1.75} className="mx-auto h-5 w-5" aria-hidden="true" />
                  <span className="block text-[10px]">
                    {["Péssimo", "Ruim", "Regular", "Bom", "Ótimo"][i]}
                  </span>
                </button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function SyncDial({ score }: { score: number | null }) {
  const value = score ?? 0;
  const circumference = 2 * Math.PI * 36;
  return (
    <div className="relative mx-auto h-[72px] w-[72px] sm:h-24 sm:w-24">
      <svg
        viewBox="0 0 88 88"
        className="h-full w-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="44"
          cy="44"
          r="36"
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          className="text-white/10"
        />
        <circle
          cx="44"
          cy="44"
          r="36"
          fill="none"
          style={{ stroke: "hsl(var(--primary))" }}
          strokeWidth="4"
          strokeLinecap="round"
          className="transition-all duration-700"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/45 font-semibold">
          SYNC
        </span>
        <span className="text-xl sm:text-2xl font-bold tracking-tight text-white tabular-nums font-mono leading-none my-0.5">
          {score === null ? "—" : score}
        </span>
        <span className="font-mono text-[9px] text-white/35 tracking-wider font-medium">
          / 100
        </span>
      </div>
    </div>
  );
}

function CommandMetric({
  label,
  value,
  suffix,
}: {
  label: string;
  value: string;
  suffix: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-2 sm:p-2.5 transition-all"
    >
      <p className="text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-white/45">
        {label}
      </p>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="text-base sm:text-lg font-bold tracking-tight text-white tabular-nums font-mono leading-none">
          {value}
        </span>
        <span className="text-[10px] font-mono font-medium text-white/45 lowercase">
          {suffix}
        </span>
      </div>
    </motion.div>
  );
}
