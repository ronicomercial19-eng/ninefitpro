import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState, useCallback } from "react";
import { normalizeDailyContext, type DailyContext } from '@/services/dailyContext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { withTimeout } from '@/lib/withTimeout';
import { reportClientError } from '@/lib/clientErrorReport';
import {
  HUB_SNAPSHOT_GC_MS,
  HUB_SNAPSHOT_STALE_MS,
  hubSnapshotQueryKey,
  resolveHubScoreStatus,
  type HubScoreStatus,
} from '@/lib/hubSnapshotRead';

export type HubMetricStatus = "not_collected" | "available" | "stale" | "error" | "offline";
export type { HubScoreStatus };

export interface HubMetric {
  value: number | null;
  status: HubMetricStatus;
  source: string | string[] | null;
  observed_at: string | null;
}

export interface HubSnapshot {
  weight: HubMetric;
  engagement: HubMetric;
  streak: number;
  context?: DailyContext;
  version: number;
  status: string;
  generated_at: string | null;
  athlete?: { id: string; name: string | null; level?: number | null; total_xp?: number | null };
  sync: HubMetric;
  dimensions: {
    treino: HubMetric;
    nutri: HubMetric;
    sono: HubMetric;
    mob: HubMetric;
    hidr: HubMetric;
  };
  weekly: { treinos: number; nutri: number; minutos: number };
  vitals: {
    water: HubMetric;
    hrv: HubMetric;
    calories: HubMetric;
    heart_rate: HubMetric;
  };
}

const emptyMetric = (): HubMetric => ({
  value: null,
  status: "not_collected",
  source: null,
  observed_at: null,
});

function numericOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function mapMetric(raw: unknown): HubMetric {
  if (!raw || typeof raw !== "object") return emptyMetric();
  const value = raw as Record<string, unknown>;
  const allowed: HubMetricStatus[] = ["not_collected", "available", "stale", "error", "offline"];
  const status = allowed.includes(value.status as HubMetricStatus)
    ? value.status as HubMetricStatus
    : numericOrNull(value.value) === null ? "not_collected" : "available";

  return {
    value: status === "not_collected" ? null : numericOrNull(value.value),
    status,
    source: typeof value.source === "string" || Array.isArray(value.source)
      ? value.source as string | string[]
      : null,
    observed_at: typeof value.observed_at === "string" ? value.observed_at : null,
  };
}

function count(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function mapPayload(raw: unknown): HubSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, any>;
  const dimensions = value.dimensions ?? {};
  const vitals = value.vitals ?? {};
  const weekly = value.weekly ?? {};

  return {
    version: count(value.version) || 1,
    weight: mapMetric(value.weight),
    engagement: mapMetric(value.engagement),
    streak: count(value.streak),
    context: value.context ? normalizeDailyContext(value.context) : undefined,
    status: typeof value.status === "string" ? value.status : "calibrating",
    generated_at: typeof value.generated_at === "string" ? value.generated_at : null,
    athlete: value.athlete && typeof value.athlete === "object"
      ? { id: String(value.athlete.id ?? ""), name: typeof value.athlete.name === "string" ? value.athlete.name : null, level: numericOrNull(value.athlete.level), total_xp: numericOrNull(value.athlete.total_xp) }
      : undefined,
    sync: mapMetric(value.sync),
    dimensions: {
      treino: mapMetric(dimensions.treino),
      nutri: mapMetric(dimensions.nutri),
      sono: mapMetric(dimensions.sono),
      mob: mapMetric(dimensions.mob),
      hidr: mapMetric(dimensions.hidr),
    },
    weekly: {
      treinos: count(weekly.treinos),
      nutri: count(weekly.nutri),
      minutos: count(weekly.minutos),
    },
    vitals: {
      water: mapMetric(vitals.water),
      hrv: mapMetric(vitals.hrv),
      calories: mapMetric(vitals.calories),
      heart_rate: mapMetric(vitals.heart_rate),
    },
  };
}

function scoreStatus(snapshot: HubSnapshot | null): HubScoreStatus {
  if (!snapshot) return "calibrating";
  if (snapshot.sync.status === "offline") return "offline";
  if (snapshot.sync.status === "error") return "error";
  if (snapshot.sync.value === null || snapshot.sync.status === "not_collected") return "calibrating";
  if (snapshot.sync.status === "stale") return "stale";
  return "available";
}

/**
 * Single read-model for the Hub. The authenticated RPC resolves the athlete
 * server-side; no user or athlete identity is trusted from the browser.
 */
export const useAthleteScores = (athleteId: string | undefined | null) => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [online, setOnline] = useState(
    () => typeof navigator === "undefined" || navigator.onLine,
  );
  const queryKey = hubSnapshotQueryKey(user?.id, athleteId);

  // Cache compartilhado (Início, Hub, Compartilhar, Ajuste): voltar para a
  // tela mostra o último snapshot confirmado na hora e atualiza em segundo
  // plano. Sem reset no mount, sem zero falso enquanto carrega.
  const query = useQuery({
    queryKey,
    enabled: !!athleteId && !!user?.id,
    staleTime: HUB_SNAPSHOT_STALE_MS,
    gcTime: HUB_SNAPSHOT_GC_MS,
    retry: 1,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<HubSnapshot | null> => {
      const { data: result, error: rpcError } = await withTimeout(
        supabase.rpc("fn_get_hub_snapshot" as any),
      );
      if (rpcError) throw rpcError;
      const mapped = mapPayload(result);
      if (mapped?.context && user?.id) {
        queryClient.setQueryData(['daily-context', user.id], mapped.context);
      }
      return mapped;
    },
  });

  useEffect(() => {
    if (query.isError) reportClientError('hub_snapshot', crypto.randomUUID());
  }, [query.isError, query.errorUpdatedAt]);

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, user?.id, athleteId]);

  useEffect(() => {
    if (!athleteId || !user?.id) return;
    let cancelled = false;
    const userIdRef = { current: null as string | null };
    void supabase.auth.getUser().then(({ data: authData }) => {
      if (!cancelled) userIdRef.current = authData.user?.id ?? null;
    });

    let refreshTimer: number | undefined;
    const scheduleFetch = () => {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => void refresh(), 250);
    };
    const onOffline = () => { window.clearTimeout(refreshTimer); setOnline(false); };
    const onOnline = () => { setOnline(true); scheduleFetch(); };
    const onVisible = () => { if (document.visibilityState === "visible") scheduleFetch(); };
    const refreshEvents = ["9fit:sync_updated", "9fit:workout-updated", "9fit:protocol_completed", "9fit:nutrition-updated", "9fit:water-updated", "9fit:vitals-updated", "9fit:hydration-updated", "9fit:user-state-invalidated", "9fit:profile-updated", "9fit:day-reviewed"];
    refreshEvents.forEach(event => window.addEventListener(event, scheduleFetch));
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);

    const channelName = `hub-snapshot:${athleteId}:${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(channelName)
      .on("postgres_changes", { event: "*", schema: "public", table: "daily_checkins", filter: `athlete_id=eq.${athleteId}` }, scheduleFetch)
      .on("postgres_changes", { event: "*", schema: "public", table: "athlete_day_reviews", filter: `athlete_id=eq.${athleteId}` }, scheduleFetch)
      .on("postgres_changes", { event: "*", schema: "public", table: "nutrition_logs", filter: `athlete_id=eq.${athleteId}` }, scheduleFetch)
      .on("postgres_changes", { event: "*", schema: "public", table: "bio_hrv_logs", filter: `user_id=eq.${user.id}` }, scheduleFetch)
      .on("postgres_changes", { event: "*", schema: "public", table: "bio_heart_rate_logs", filter: `user_id=eq.${user.id}` }, scheduleFetch)
      .on("postgres_changes", { event: "*", schema: "public", table: "hydration_logs", filter: `athlete_id=eq.${athleteId}` }, scheduleFetch)
      .on("postgres_changes",
        { event: "UPDATE", schema: "public", table: "athletes", filter: `id=eq.${athleteId}` },
        scheduleFetch)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "sync_score_logs", filter: `user_id=eq.${user.id}` },
        (payload: any) => {
          const userId = payload?.new?.user_id;
          if (!userIdRef.current || userId === userIdRef.current) scheduleFetch();
        })
      .on("postgres_changes",
        { event: "*", schema: "public", table: "workout_executions", filter: `athlete_id=eq.${athleteId}` },
        scheduleFetch)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "master_registry", filter: `user_id=eq.${user.id}` },
        (payload: any) => {
          const userId = payload?.new?.user_id ?? payload?.old?.user_id;
          if (!userIdRef.current || userId === userIdRef.current) scheduleFetch();
        })
      .subscribe();

    return () => {
      cancelled = true;
      window.clearTimeout(refreshTimer);
      refreshEvents.forEach(event => window.removeEventListener(event, scheduleFetch));
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
      void supabase.removeChannel(channel);
    };
  }, [athleteId, refresh, user?.id]);

  const data = query.data ?? null;
  const status = resolveHubScoreStatus({
    online,
    hasAthlete: !!athleteId,
    isPending: query.isPending,
    isError: query.isError,
    hasData: data != null,
    snapshotStatus: scoreStatus(data),
  });
  const error = query.isError
    ? ((query.error as Error | null)?.message ?? "Não foi possível carregar o Hub.")
    : !online
      ? "Sem conexão. Exibindo o último estado disponível."
      : null;

  return { data, status, loading: status === "loading", error, refresh };
};

export const getAthleteScores = async (): Promise<HubSnapshot | null> => {
  const { data, error } = await withTimeout(supabase.rpc("fn_get_hub_snapshot" as any));
  if (error) throw error;
  return mapPayload(data);
};
