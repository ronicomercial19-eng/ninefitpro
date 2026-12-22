import { useEffect, useState, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

export type CreditState = {
  total: number;
  used: number;
  remaining: number;
  plan_type: string;
};

const empty: CreditState = { total: 0, used: 0, remaining: 0, plan_type: "base_2990" };

export function useCredits(athleteId?: string | null) {
  const [state, setState] = useState<CreditState>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  // Último saldo confirmado: refresh/realtime não apaga o número da tela.
  const [confirmed, setConfirmed] = useState(false);
  const confirmedFor = useRef<string | null>(null);

  const revision = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++revision.current;
    if (!athleteId) { confirmedFor.current = null; setConfirmed(false); setState(empty); setError(false); setLoading(false); return; }
    if (confirmedFor.current !== athleteId) { setConfirmed(false); setLoading(true); }
    const { data, error: readError } = await supabase
      .from("athlete_credits" as any)
      .select("credits_total, credits_used, credits_remaining, plan_type")
      .eq("athlete_id", athleteId)
      .maybeSingle();
    if (request !== revision.current) return;
    const row: any = data;
    if (!readError && row?.credits_remaining != null) {
      confirmedFor.current = athleteId;
      setConfirmed(true);
      setError(false);
      setState({
        total: row.credits_total ?? 0,
        used: row.credits_used ?? 0,
        remaining: row.credits_remaining ?? 0,
        plan_type: row.plan_type ?? "base_2990",
      });
    } else {
      // Falha de leitura não vira saldo zero: mantém o último confirmado (stale).
      setError(true);
      if (confirmedFor.current !== athleteId) setState(empty);
    }
    setLoading(false);
  }, [athleteId]);

  useEffect(() => {
    const update = (event: Event) => {
      if ((event as CustomEvent).detail === athleteId) void refresh();
    };
    void refresh();
    window.addEventListener("9fit:credits-changed", update);
    return () => {
      revision.current++;
      window.removeEventListener("9fit:credits-changed", update);
    };
  }, [refresh, athleteId]);

  useEffect(() => {
    if (!athleteId) return;
    const channelName = `credits-${athleteId}-${Math.random().toString(36).slice(2, 8)}`;
    const ch = supabase
      .channel(channelName)
      .on("postgres_changes", { event: "*", schema: "public", table: "athlete_credits", filter: `athlete_id=eq.${athleteId}` }, () => refresh())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [athleteId, refresh]);

  return { ...state, loading, error, confirmed, stale: error && confirmed, refresh };
}
