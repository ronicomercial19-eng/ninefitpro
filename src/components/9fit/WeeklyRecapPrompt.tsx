import { lazy, Suspense, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAthleteId } from "@/hooks/useAthleteId";
import type { Achievement } from "@/components/9fit/AchievementShareSheet";
import { weeklyRecapFromReads } from "@/components/9fit/weeklyRecap";
import { browserLocalStorage, readScopedItem, writeScopedItem } from "@/lib/userScopedStorage";

const AchievementShareSheet = lazy(() =>
  import("@/components/9fit/AchievementShareSheet").then((module) => ({ default: module.AchievementShareSheet }))
);

/** Chave de semana ISO (ex: "2026-W36") — usada só para não repetir o recap na mesma semana. */
function isoWeekKey(d = new Date()) {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${date.getUTCFullYear()}-W${weekNo}`;
}

// Marca de exibição isolada por atleta: outra conta no mesmo aparelho
// não perde (nem herda) o recap da semana. Chave legada sem dono é inerte.
const STORAGE_KEY = "9fit_weekly_recap_shown";

/**
 * Monta o card de "Resumo da semana" com dados confirmados.
 * Falha de uma consulta não vira zero e não marca a semana como já exibida.
 * Semana vazia confirmada também não abre o card.
 */
async function buildWeeklyRecap(athleteId: string, userId: string): Promise<Achievement | null> {
  const since = new Date();
  since.setDate(since.getDate() - 7);
  const sinceIso = since.toISOString();

  const [workouts, records, scores] = await Promise.all([
    supabase.from("workout_executions").select("id", { count: "exact", head: true })
      .eq("athlete_id", athleteId).eq("status", "completed").gte("completed_at", sinceIso),
    supabase.from("personal_records").select("id", { count: "exact", head: true })
      .eq("athlete_id", athleteId).gte("created_at", sinceIso),
    supabase.from("sync_score_logs").select("score")
      .eq("user_id", userId).gte("created_at", sinceIso).order("created_at", { ascending: false }),
  ]);

  const recap = weeklyRecapFromReads(
    { ok: !workouts.error, count: workouts.count },
    { ok: !records.error, count: records.count },
    {
      ok: !scores.error && Array.isArray(scores.data),
      scores: Array.isArray(scores.data)
        ? scores.data.map((row) => {
            const score = Number(row.score);
            return row.score == null || !Number.isFinite(score) ? null : score;
          })
        : null,
    },
  );
  return recap.kind === "ready" ? recap.card : null;
}

/**
 * Dispara automaticamente o convite de compartilhar o recap semanal, no máximo 1x por semana
 * ISO, e só quando há atividade real confirmada. Uma falha de leitura não grava a semana.
 * Renderizar uma vez perto da raiz do app autenticado (ex.: dentro do layout do Hub).
 */
export function WeeklyRecapPrompt() {
  const { athleteId } = useAthleteId();
  const [achievement, setAchievement] = useState<Achievement | null>(null);

  useEffect(() => {
    if (!athleteId) return;
    const weekKey = isoWeekKey();
    if (typeof window === "undefined") return;
    if (readScopedItem(browserLocalStorage(), STORAGE_KEY, athleteId) === weekKey) return;
    let cancelled = false;

    (async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user || cancelled) return;
        const recap = await buildWeeklyRecap(athleteId, user.id);
        if (!recap || cancelled) return;
        writeScopedItem(browserLocalStorage(), STORAGE_KEY, athleteId, weekKey);
        setAchievement(recap);
      } catch {
        // Falha não marca a semana. A próxima visita ao Hub pode ler de novo.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [athleteId]);

  return achievement ? (
    <Suspense fallback={null}>
      <AchievementShareSheet achievement={achievement} onClose={() => setAchievement(null)} />
    </Suspense>
  ) : null;
}
