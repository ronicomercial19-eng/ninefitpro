import { lazy, Suspense, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown } from "lucide-react";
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

// Identidade travada: laranja = estado, gelo = número, champanhe = detalhe.
// Sem semáforo (cyan/emerald/red): o estado é 1 palavra, não uma cor nova.
function getStatusTheme(score: number | null, status: HubScoreStatus) {
  const label =
    status === "offline" ? "OFFLINE" :
    status === "error" ? "ERRO" :
    status === "loading" ? "LENDO" :
    score === null || status === "calibrating" ? "CALIBRANDO" :
    status === "stale" ? "ANTERIOR" :
    score >= 80 ? "ALTA" :
    score >= 60 ? "ESTÁVEL" : "ATENÇÃO";
  return { color: "hsl(var(--primary))", label };
}

export function SyncScoreRing({ score, status, breakdown, hidePillars }: Props) {
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const measured = typeof score === "number" && Number.isFinite(score);
  const safeScore = measured ? Math.max(0, Math.min(100, score)) : 0;
  const theme = getStatusTheme(score, status);

  const unmeasuredTiltRef = useTiltCard<HTMLDivElement>({
    haloColor: "hsl(var(--primary) / 0.14)",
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
        className="hub-card-interactive rounded-2xl border border-white/10 bg-background p-5 relative overflow-hidden group"
      >
        <div className="relative flex flex-col sm:flex-row items-center gap-5">
          <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
            <div className="relative flex flex-col items-center text-center">
              <span className="font-serif italic text-6xl leading-none text-foreground">—</span>
              <span className="mt-2 text-[9px] font-mono tracking-[0.25em] uppercase text-primary font-bold">{theme.label}</span>
            </div>
          </div>
          <div className="flex-1 text-center sm:text-left">
            <p className="font-serif italic text-xl leading-snug text-foreground mb-1">
              {status === "offline" ? "Você está sem conexão." : status === "error" ? "Não foi possível atualizar seu Sync." : status === "loading" ? "Atualizando seus registros…" : "Seu Sync começa com seus registros."}
            </p>
            {status === "calibrating" && <button
               onClick={() => setCalibrationOpen(true)}
              className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary underline underline-offset-4"
            >
              Responder check-in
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
      className="hub-card-interactive rounded-2xl border border-white/10 bg-background p-5 sm:p-6 relative overflow-hidden group cursor-pointer"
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
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono tracking-[0.25em] uppercase font-bold text-foreground">
            SYNC
          </span>
        </div>

        <span className="text-[10px] font-mono uppercase font-bold tracking-[0.25em] text-primary">{theme.label}</span>
      </div>

      {/* Número-herói serifado fora do anel; anel é só hairline */}
      <div className="relative z-10 flex items-center justify-between gap-4 my-2 sm:my-3">
        <div>
          <span className="font-serif italic text-8xl leading-none text-foreground">{Math.round(safeScore)}</span>
          <span className="ml-2 text-xs font-mono text-muted-foreground">/100</span>
        </div>
        <svg role="img" aria-label={`Índice Sync: ${Math.round(safeScore)} de 100`} className="h-28 w-28 shrink-0 -rotate-90" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="44" fill="transparent" stroke="rgba(242,240,236,0.14)" strokeWidth="1.5" strokeDasharray="207 276" strokeLinecap="round" />
          <circle cx="50" cy="50" r="44" fill="transparent" stroke={theme.color} strokeWidth="1.5" strokeDasharray={`${(safeScore / 100) * 207} 276`} strokeLinecap="round" style={{ transition: "stroke-dasharray 1.2s cubic-bezier(0.16, 1, 0.3, 1)" }} />
        </svg>
      </div>

      {!hidePillars && <>
      <div className="relative z-10 border-t border-white/10">
        {([["Treino", treinoTime], ["Nutrição", nutriKcal], ["Mobilidade", moveKcal]] as const).map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between border-b border-white/[0.06] py-2">
            <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">{label}</span>
            <span className="font-serif italic text-xl text-foreground">{value}</span>
          </div>
        ))}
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
          <span>{showDetails ? "Ocultar pilares" : "5 pilares"}</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-300 ${showDetails ? "rotate-180 text-primary" : ""}`} />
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
            <BreakdownRow label="Treino" value={breakdown.treino} />
            <BreakdownRow label="Nutrição" value={breakdown.nutri} />
            <BreakdownRow label="Sono" value={breakdown.sono} />
            <BreakdownRow label="Mobilidade" value={breakdown.mob} />
            <BreakdownRow label="Hidratação" value={breakdown.hidr} />
          </motion.div>
        )}
      </AnimatePresence></>}
    </div>
  );
}

function BreakdownRow({ label, value }: { label: string; value: number | null }) {
  const width = value === null ? 0 : Math.min(100, Math.max(0, value));
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 text-xs">
      <span className="w-28 shrink-0 truncate text-[11px] text-foreground/80">{label}</span>
      <div className="flex-1 h-px bg-white/15">
        <div
          className="h-px bg-foreground transition-all duration-700"
          style={{ width: `${width}%` }}
        />
      </div>
      <span className="text-[11px] font-mono tabular-nums text-champagne w-10 text-right">
        {value === null ? "—" : `${Math.round(value)}%`}
      </span>
    </div>
  );
}

