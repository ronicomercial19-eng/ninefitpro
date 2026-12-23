import { lazy, Suspense, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Flame, Utensils, Zap, ChevronDown } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import type { HubScoreStatus } from "@/hooks/useAthleteScores";
import { useTiltCard } from "@/hooks/useTiltCard";
const EmojiCalibrationQuiz = lazy(() =>
  import('./EmojiCalibrationQuiz').then((module) => ({ default: module.EmojiCalibrationQuiz }))
);

interface Props {
  hidePillars?: boolean;
  score: number | null;
  status: HubScoreStatus;
  breakdown?: {
    treino: number | null;
    nutri: number | null;
    sono: number | null;
    mob: number | null;
    hidr: number | null;
  };
}

// NINE: estado em gelo/champanhe; laranja só pede ação (atenção).
const COLOR_LOW = "hsl(var(--primary))";
const COLOR_MID = "hsl(var(--foreground))";
const COLOR_HIGH = "hsl(var(--champagne))";

function getStatusTheme(score: number | null, status: HubScoreStatus) {
  if (status === "offline" || status === "error") {
    return {
      color: COLOR_LOW,
      bgGlow: "rgba(232, 87, 26, 0.12)",
      label: status === "offline" ? "OFFLINE" : "ERRO",
      badgeClass: "text-primary border-primary/40",
      dotClass: "bg-primary",
    };
  }
  if (score === null || status === "calibrating" || status === "loading") {
    return {
      color: "rgba(242, 240, 236, 0.45)",
      bgGlow: "rgba(242, 240, 236, 0.06)",
      label: status === "loading" ? "ATUALIZANDO" : "CALIBRANDO",
      badgeClass: "text-foreground/70 border-foreground/20",
      dotClass: "bg-foreground/60",
    };
  }
  if (status === "stale") {
    return { color: COLOR_HIGH, bgGlow: "rgba(201, 168, 106, 0.10)", label: "LEITURA ANTERIOR", badgeClass: "text-[hsl(var(--champagne))] border-[hsl(var(--champagne))]/40", dotClass: "bg-[hsl(var(--champagne))]" };
  }
  if (score >= 80) {
    return {
      color: COLOR_HIGH,
      bgGlow: "rgba(201, 168, 106, 0.12)",
      label: "ALTA SINCRONIA",
      badgeClass: "text-[hsl(var(--champagne))] border-[hsl(var(--champagne))]/40",
      dotClass: "bg-[hsl(var(--champagne))]",
    };
  }
  if (score >= 60) {
    return {
      color: COLOR_MID,
      bgGlow: "rgba(242, 240, 236, 0.06)",
      label: "ESTÁVEL",
      badgeClass: "text-foreground/80 border-foreground/25",
      dotClass: "bg-foreground",
    };
  }
  return {
    color: COLOR_LOW,
    bgGlow: "rgba(232, 87, 26, 0.12)",
    label: "ATENÇÃO",
    badgeClass: "text-primary border-primary/40",
    dotClass: "bg-primary",
  };
}

export function SyncScoreRing({ score, status, breakdown, hidePillars }: Props) {
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const measured = typeof score === "number" && Number.isFinite(score);
  const safeScore = measured ? Math.max(0, Math.min(100, score)) : 0;
  const theme = getStatusTheme(score, status);

  const unmeasuredTiltRef = useTiltCard<HTMLDivElement>({
    haloColor: "rgba(242, 240, 236, 0.08)",
    maxTilt: 4.5,
    scale: 1.012,
  });

  const measuredTiltRef = useTiltCard<HTMLDivElement>({
    haloColor: `color-mix(in srgb, ${theme.color} 21%, transparent)`,
    maxTilt: 4.8,
    scale: 1.012,
  });

  if (!measured) {
    return (
      <div
        ref={unmeasuredTiltRef}
        tabIndex={0}
        className="hub-card-interactive relative overflow-hidden rounded-3xl border border-foreground/[0.08] border-t-[hsl(var(--champagne))]/50 bg-card p-5 sm:p-7"
      >
        <div className="relative flex flex-col sm:flex-row items-center gap-5">
          <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
            <span className="absolute w-20 h-20 rounded-full border border-foreground/15" />
            <div className="relative flex flex-col items-center text-center">
              <span className="text-4xl text-foreground/40 font-[Georgia,'Times_New_Roman',serif]">—</span>
              <span className="mt-1 text-[9px] tracking-[0.18em] uppercase text-foreground/50 font-semibold">{theme.label}</span>
            </div>
          </div>
          <div className="flex-1 text-center sm:text-left">
            <p className="text-sm text-white font-bold font-display leading-snug mb-1">
              {status === "offline" ? "Sem conexão." : status === "error" ? "Sync não atualizado." : status === "loading" ? "Lendo seus registros…" : "Seu Sync começa hoje."}
            </p>
            <p className="text-xs text-neutral-400 leading-relaxed mb-3">
              {status === "offline" || status === "error" ? "Registros preservados. Atualize quando voltar." : "Um check-in e a leitura começa."}
            </p>
            {(status === "calibrating" || status === "stale") && <button
               onClick={() => setCalibrationOpen(true)}
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold uppercase tracking-[0.06em] text-background transition-transform active:scale-[0.99]"
            >
              Responder check-in <ArrowRight className="w-4 h-4" />
            </button>}
          </div>
        </div>
        <Dialog open={calibrationOpen} onOpenChange={setCalibrationOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Calibração diária</DialogTitle><DialogDescription>Registre como você está hoje para atualizar seu contexto diário.</DialogDescription></DialogHeader>
            {calibrationOpen && <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Carregando…</p>}>
              <EmojiCalibrationQuiz onComplete={() => setCalibrationOpen(false)} />
            </Suspense>}
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // These are dimension scores, not measured duration or energy expenditure.
  const formatDimension = (value: number | null | undefined) =>
    typeof value === "number" && Number.isFinite(value)
      ? `${Math.round(Math.max(0, Math.min(100, value)))}/100` : "Sem dados";
  const treinoTime = formatDimension(breakdown?.treino);
  const nutriKcal = formatDimension(breakdown?.nutri);
  const moveKcal = formatDimension(breakdown?.mob);

  return (
    <div
      ref={measuredTiltRef}
      tabIndex={0}
      role="region"
      aria-label="Performance Sync"
      className="hub-card-interactive relative cursor-pointer overflow-hidden rounded-3xl border border-foreground/[0.08] border-t-[hsl(var(--champagne))]/50 bg-card p-5 sm:p-7"
      onClick={() => setShowDetails(!showDetails)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setShowDetails(!showDetails);
        }
      }}
    >
      {/* Cabeçalho do Card com Título e Status de Performance */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 mb-2">
        <span className="text-[11px] font-semibold tracking-[0.18em] uppercase text-primary">
          NINE / SYNC
        </span>

        <div className={`flex items-center px-2 py-0.5 rounded-full border text-[9px] font-mono uppercase font-bold tracking-wider ${theme.badgeClass}`}>
          <span>{theme.label}</span>
        </div>
      </div>

      {/* Arco Central Biomecânico de Alta Resolução */}
      <div className="relative z-10 flex flex-col items-center justify-center my-2 sm:my-3">
        <div className="relative w-48 h-36 flex items-center justify-center">
          {/* Segmentos de tick do semicírculo */}
          <svg role="img" aria-label={`Índice Sync: ${Math.round(safeScore)} de 100`} className="w-44 h-44 -rotate-90" viewBox="0 0 100 100">
            {/* Trilha de fundo */}
            <circle
              cx="50"
              cy="50"
              r="40"
              fill="transparent"
              stroke="rgba(242, 240, 236, 0.10)"
              strokeWidth="7"
              strokeDasharray="188 251"
              strokeLinecap="round"
            />
            {/* Arco Ativo com Brilho Neon */}
            <circle
              cx="50"
              cy="50"
              r="40"
              fill="transparent"
              stroke={theme.color}
              strokeWidth="7"
              strokeDasharray={`${(safeScore / 100) * 188} 251`}
              strokeLinecap="round"
              style={{
                transition: "stroke-dasharray 1.2s cubic-bezier(0.16, 1, 0.3, 1)",
              }}
            />
          </svg>

          {/* Display central numérico */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pt-2">
            <div className="flex items-baseline">
              <span className="text-6xl sm:text-7xl tracking-tight text-foreground font-[Georgia,'Times_New_Roman',serif]">
                {Math.round(safeScore)}
              </span>
              <span className="text-xs text-[hsl(var(--champagne))] ml-1">/100</span>
            </div>
            <span className="text-[9px] font-mono tracking-[0.25em] uppercase text-neutral-400 mt-0.5">
              SYNC
            </span>
          </div>
        </div>
      </div>

      {!hidePillars && <>
      <div className="relative z-10 grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.06] text-center">
        <div className="px-2 py-1">
          <div className="flex items-center justify-center gap-1 text-foreground/50 mb-0.5">
            <Flame className="w-3.5 h-3.5" />
            <span className="text-[9px] font-mono uppercase tracking-wider text-neutral-400">Treino</span>
          </div>
          <span className="text-lg text-foreground font-[Georgia,'Times_New_Roman',serif]">{treinoTime}</span>
        </div>

        <div className="px-2 py-1">
          <div className="flex items-center justify-center gap-1 text-foreground/50 mb-0.5">
            <Utensils className="w-3.5 h-3.5" />
            <span className="text-[9px] font-mono uppercase tracking-wider text-neutral-400">Nutri</span>
          </div>
          <span className="text-lg text-foreground font-[Georgia,'Times_New_Roman',serif]">{nutriKcal}</span>
        </div>

        <div className="px-2 py-1">
          <div className="flex items-center justify-center gap-1 text-foreground/50 mb-0.5">
            <Zap className="w-3.5 h-3.5" />
            <span className="text-[9px] font-mono uppercase tracking-wider text-neutral-400">Mobilidade</span>
          </div>
          <span className="text-lg text-foreground font-[Georgia,'Times_New_Roman',serif]">{moveKcal}</span>
        </div>
      </div>

      {/* Detalhamento Expansível com Análise Neuromotora */}
      <div className="relative z-10 mt-3 pt-1 flex items-center justify-center">
        <button
          type="button"
          aria-expanded={showDetails}
          onClick={(e) => {
            e.stopPropagation();
            setShowDetails(!showDetails);
          }}
          className="inline-flex items-center gap-1 text-[10px] font-mono text-neutral-400 hover:text-white transition-colors uppercase tracking-widest"
        >
          <span>{showDetails ? "Ocultar pilares" : "Ver os 5 pilares"}</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-300 ${showDetails ? "rotate-180 text-[hsl(var(--champagne))]" : ""}`} />
        </button>
      </div>

      <AnimatePresence>
        {showDetails && breakdown && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3 }}
            className="relative z-10 pt-3 mt-2 border-t border-white/[0.06] space-y-2 overflow-hidden"
          >
            <BreakdownRow label="Treino" value={breakdown.treino} color="hsl(var(--foreground))" />
            <BreakdownRow label="Nutrição" value={breakdown.nutri} color="hsl(var(--foreground))" />
            <BreakdownRow label="Sono" value={breakdown.sono} color="hsl(var(--foreground))" />
            <BreakdownRow label="Mobilidade" value={breakdown.mob} color="hsl(var(--foreground))" />
            <BreakdownRow label="Hidratação" value={breakdown.hidr} color="hsl(var(--foreground))" />
          </motion.div>
        )}
      </AnimatePresence></>}
    </div>
  );
}

function BreakdownRow({ label, value, color }: { label: string; value: number | null; color: string }) {
  const width = value === null ? 0 : Math.min(100, Math.max(0, value));
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 text-xs">
      <span className="w-36 shrink-0 truncate text-[11px] font-medium text-neutral-300">{label}</span>
      <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${width}%`, backgroundColor: color }}
        />
      </div>
      <span className="w-10 text-right text-sm text-[hsl(var(--champagne))] font-[Georgia,'Times_New_Roman',serif]">
        {value === null ? "—" : `${Math.round(value)}%`}
      </span>
    </div>
  );
}

