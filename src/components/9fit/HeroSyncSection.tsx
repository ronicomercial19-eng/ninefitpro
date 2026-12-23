import { SyncScoreRing } from "./SyncScoreRing";
import { RefreshCw } from "lucide-react";
import type { HubScoreStatus } from "@/hooks/useAthleteScores";

interface Props {
  name: string;
  syncScore: number | null;
  scoreStatus?: HubScoreStatus;
  breakdown: {
    treino: number | null;
    nutri: number | null;
    sono: number | null;
    mob: number | null;
    hidr: number | null;
  };
  lastUpdate?: string;
  onRefresh?: () => void;
  onDiagnosis?: () => void;
  routinePillars?: boolean;
}
export function HeroSyncSection({
  syncScore,
  breakdown,
  routinePillars,
  scoreStatus = "calibrating",
  lastUpdate,
  onRefresh,
  onDiagnosis,
}: Props) {
  const measured =
    typeof syncScore === "number" &&
    Number.isFinite(syncScore) &&
    ["available", "stale", "offline"].includes(scoreStatus);
  const value = measured
    ? Math.round(Math.max(0, Math.min(100, syncScore!)))
    : null;
  const updated =
    lastUpdate && Number.isFinite(new Date(lastUpdate).getTime())
      ? new Date(lastUpdate).toLocaleString("pt-BR", {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;
  const message =
    scoreStatus === "offline" ? "Offline." :
    scoreStatus === "error" ? "Sem leitura." :
    scoreStatus === "stale" ? "Leitura anterior." :
    scoreStatus === "loading" ? "Lendo…" :
    value === null ? "Sem leitura ainda." : "";
  return (
    <section aria-label="Resumo SYNC" className="min-w-0 space-y-3">
      <div className="min-h-[18rem] sm:min-h-[15rem]">
      <SyncScoreRing
        score={value}
        status={scoreStatus}
        breakdown={breakdown}
        hidePillars={routinePillars}
      />
      </div>
      {message && <p className="px-1 text-xs text-muted-foreground" role="status">{message}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-3">
        {/* Check-in mora no palco (SyncScoreRing): um botão laranja por tela. */}
        {onDiagnosis && (
          <button
            type="button"
            onClick={onDiagnosis}
            className="min-h-11 text-sm text-foreground/70 underline-offset-4 hover:underline"
          >
            Como o número é formado
          </button>
        )}
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={scoreStatus === "loading" || scoreStatus === "offline"}
            className="inline-flex min-h-11 items-center gap-2 text-xs text-muted-foreground disabled:opacity-50"
          >
            <RefreshCw size={14} aria-hidden="true" />
            Atualizar leitura
          </button>
        )}
        <span className="text-[11px] text-muted-foreground">
          {updated ? `Leitura de ${updated}` : value !== null ? "Leitura de hoje confirmada" : "Aguardando leitura confirmada"}
        </span>
      </div>
    </section>
  );
}
