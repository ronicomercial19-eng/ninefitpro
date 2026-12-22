import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { withTimeout } from "@/lib/withTimeout";
export type CreditState = { total: number; used: number; remaining: number; plan_type: string };
const empty: CreditState = { total: 0, used: 0, remaining: 0, plan_type: "base_2990" };
/** Fonte unica: TopBar, RON e qualquer tela leem o mesmo cache react-query. */
export function useCredits(athleteId?: string | null) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["athlete-credits", athleteId], enabled: !!athleteId, staleTime: 30_000, retry: 1,
    queryFn: async (): Promise<CreditState> => {
      const { data, error } = await withTimeout(supabase.from("athlete_credits" as any)
        .select("credits_total, credits_used, credits_remaining, plan_type")
        .eq("athlete_id", athleteId!).maybeSingle());
      if (error) throw error;
      const row: any = data;
      if (!row || row.credits_remaining == null) throw new Error("Saldo de fichas nao confirmado");
      return { total: row.credits_total ?? 0, used: row.credits_used ?? 0, remaining: row.credits_remaining ?? 0, plan_type: row.plan_type ?? "base_2990" };
    },
  });
  useEffect(() => {
    if (!athleteId) return;
    const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["athlete-credits", athleteId] });
    const onEvent = (event: Event) => { if ((event as CustomEvent).detail === athleteId) invalidate(); };
    window.addEventListener("9fit:credits-changed", onEvent);
    const channel = supabase.channel(`credits-${athleteId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "athlete_credits", filter: `athlete_id=eq.${athleteId}` }, invalidate).subscribe();
    return () => { window.removeEventListener("9fit:credits-changed", onEvent); void supabase.removeChannel(channel); };
  }, [athleteId, queryClient]);
  const confirmed = query.data != null;
  return { ...(query.data ?? empty), loading: !!athleteId && query.isPending, error: query.isError, confirmed,
    stale: query.isError && confirmed, refresh: async () => { await query.refetch(); } };
}
