import { useEffect } from "react";
import { Calendar, Zap } from "lucide-react";
import { useSyncScore } from "@/hooks/useSyncScore";
import { useCredits } from "@/hooks/useCredits";
import { useUserState } from "@/hooks/useUserState";
import { STATE_LABEL, STATE_COLOR, type UserState } from "@/services/adaptiveState";

/**
 * Barra de contexto do RON (estado, prontidão, fichas, agenda).
 * Componente próprio, carregado depois que o chat já abriu: os hooks de
 * sync/créditos/estado leem cache e realtime e não podem ser
 * pré-requisito da abertura. Se algo aqui falhar, o boundary local do
 * sheet mostra o fallback e a conversa segue.
 */
export function RonStatusBar({
  athleteId,
  googleToken,
  onGoogleAction,
  onStateChange,
}: {
  athleteId: string | null;
  googleToken: string | null;
  onGoogleAction: () => void;
  onStateChange: (state: UserState) => void;
}) {
  const { remaining, loading: creditLoading, error: creditError, confirmed: creditConfirmed, stale: creditStale } = useCredits(athleteId);
  // Sync da mesma fonte única do Início/Hub/Nexus.
  const syncScore = useSyncScore(athleteId).value;
  const { state } = useUserState();

  useEffect(() => {
    onStateChange(state);
  }, [state, onStateChange]);

  return (
    <div className="px-4 py-2 mt-2 bg-white/[0.02] border-y border-white/5 flex items-center justify-between text-[11px] overflow-x-auto no-scrollbar">
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-muted-foreground">Estado:</span>
        <span
          className="font-bold uppercase tracking-wider text-[10px] px-2 py-0.5 rounded"
          style={{ color: STATE_COLOR[state] ?? STATE_COLOR.unknown, background: `color-mix(in srgb, ${STATE_COLOR[state] ?? STATE_COLOR.unknown} 13%, transparent)` }}
        >
          {STATE_LABEL[state] ?? STATE_LABEL.unknown}
        </span>
      </div>
      <div className="flex items-center gap-3 shrink-0 text-muted-foreground">
        <span>Prontidão: <b className="text-white">{syncScore == null ? "Sem leitura" : `${syncScore}%`}</b></span>
        <span>·</span>
        <span className="flex items-center gap-1"><Zap className="w-3 h-3 text-primary" />{creditLoading && !creditConfirmed ? "…" : creditError && !creditConfirmed ? "—" : `${remaining}${creditStale ? " (última leitura)" : ""} fichas`}</span>
        <span>·</span>
        <button
          onClick={onGoogleAction}
          className="text-primary hover:underline flex items-center gap-1 font-semibold"
        >
          <Calendar className="w-3 h-3" /> {googleToken ? "Google Agenda" : "Conectar Agenda"}
        </button>
      </div>
    </div>
  );
}
