import { Bell, UserRound, Coins, Crown, MessageSquare } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useRealtimeTable } from "@/hooks/useRealtimeTable";
import { useAthleteId } from "@/hooks/useAthleteId";
import { useCredits } from "@/hooks/useCredits";
import { loadPrimeSnapshot, type PrimeSnapshot } from "@/integrations/primeSystem";

export function NineFitTopBar() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { athleteId } = useAthleteId();
  const { remaining, loading: creditsLoading, error: creditsError, confirmed: creditsConfirmed, stale: creditsStale, refresh: refreshCredits } = useCredits(athleteId);
  const creditsUnavailable = !athleteId || (creditsError && !creditsConfirmed);
  const [unread, setUnread] = useState(0);
  const [showCredits, setShowCredits] = useState(false);
  const [snapshot, setSnapshot] = useState<PrimeSnapshot | null>(null);

  const refresh = useCallback(async () => {
    if (!user?.id) { setUnread(0); return; }
    const { count } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("is_read", false);
    setUnread(count ?? 0);
  }, [user?.id]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    let active = true;
    if (user?.id && athleteId) {
      void loadPrimeSnapshot(user.id, athleteId).then((value) => { if (active) setSnapshot(value); });
    } else setSnapshot(null);
    return () => { active = false; };
  }, [user?.id, athleteId]);

  useRealtimeTable(
    { table: "notifications", filter: user?.id ? `user_id=eq.${user.id}` : undefined, enabled: !!user?.id },
    () => refresh(),
  );

  return (
    <div className="sticky top-0 z-30 pt-safe border-b border-white/10 bg-background/95 backdrop-blur-xl">
      <div className="flex items-center justify-between gap-1 px-3 h-14">
        <button
          onClick={() => navigate("/9fit/profile")}
          className="w-11 h-11 rounded-xl flex items-center justify-center text-foreground hover:bg-white/5 hover:text-primary transition"
          aria-label="Abrir perfil"
        >
          <UserRound className="w-5 h-5" />
        </button>
        <button
          onClick={() => navigate("/9fit/os")}
          className="flex min-h-11 items-center gap-2 rounded-xl px-2"
          aria-label="Ir para o Início 9FIT PRO"
        >
          <span className="h-2 w-2 rounded-full bg-primary" />
          <span className="flex flex-col items-start leading-none">
            <strong className="font-display text-xs tracking-[0.08em] text-foreground">9FIT PRO</strong>
            <small className="mt-1 text-[9px] font-semibold tracking-[0.2em] text-muted-foreground">FIT OS</small>
          </span>
          {snapshot?.entitlement === "active" && <Crown className="w-3 h-3 text-primary ml-1" />}
        </button>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Abrir RON IA" onClick={() => window.dispatchEvent(new CustomEvent('9fit:open-ron-concierge'))} className="flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-white/5 hover:text-primary"><MessageSquare className="h-4 w-4" /></button>
          <button
            onClick={() => setShowCredits((value) => !value)}
            className={`flex items-center gap-1 px-2 min-h-10 rounded-full border transition ${
              !creditsLoading && !creditsUnavailable && remaining <= 0
                ? "border-primary text-primary glow-neon animate-pulse"
                : !creditsLoading && !creditsUnavailable && remaining < 20
                ? "border-primary/50 text-primary"
                : "border-white/10 text-foreground hover:text-primary"
            }`}
            aria-label={creditsLoading && !creditsConfirmed ? "Consultando fichas 9FIT" : creditsUnavailable ? "Saldo de fichas indisponível" : `Fichas 9FIT: ${remaining} disponíveis${creditsStale ? " (última leitura confirmada)" : ""}`}
            aria-expanded={showCredits}
            title={creditsLoading ? "Consultando fichas" : creditsUnavailable ? "Não foi possível consultar as fichas" : `${remaining} fichas disponíveis`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span className="text-[10px] font-data tabular-nums">{creditsLoading && !creditsConfirmed ? "…" : creditsUnavailable ? "?" : remaining}</span>
          </button>
          <button
            onClick={() => navigate("/9fit/notificacoes")}
            className="relative w-11 h-11 rounded-xl flex items-center justify-center text-foreground hover:bg-white/5 hover:text-primary transition"
            aria-label={unread > 0 ? `Notificações: ${unread} não lida(s)` : "Notificações"}
          >
            <Bell className="w-5 h-5" />
            {unread > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full tabular-nums bg-primary text-[9px] font-bold text-primary-foreground flex items-center justify-center glow-neon">
                {unread}
              </span>
            )}
          </button>
        </div>
      </div>
      {showCredits && (
        <div className="absolute right-3 top-14 z-50 w-64 rounded-2xl border border-white/10 bg-card p-4 shadow-xl" role="dialog" aria-label="Saldo de fichas">
          <p className="text-sm font-semibold">Fichas 9FIT</p>
          <p className="mt-1 text-sm text-muted-foreground">{creditsLoading && !creditsConfirmed ? "Consultando saldo…" : creditsUnavailable ? "Não foi possível consultar seu saldo." : creditsStale ? `${remaining} disponíveis (última leitura confirmada; a atualização falhou).` : `${remaining} disponíveis para recursos de IA.`}</p>
          {athleteId && creditsError && <button onClick={() => void refreshCredits()} className="mt-2 text-sm font-semibold text-primary underline">Tentar novamente</button>}
          <p className="mt-2 text-xs text-muted-foreground">Compra avulsa de fichas ainda não está aberta no aplicativo. Seu acesso ao plano continua em Planos; para fichas, fale com a equipe sem sair do app.</p>
          <button onClick={() => { setShowCredits(false); navigate('/9fit/planos'); }} className="mt-3 text-sm font-semibold text-primary underline">Ver meu plano</button>
          <button onClick={() => { setShowCredits(false); navigate('/9fit/mensagens'); }} className="ml-4 text-sm font-semibold text-primary underline">Falar com a equipe</button>
          <button onClick={() => setShowCredits(false)} className="ml-4 text-sm text-muted-foreground">Fechar</button>
        </div>
      )}
    </div>
  );
}
