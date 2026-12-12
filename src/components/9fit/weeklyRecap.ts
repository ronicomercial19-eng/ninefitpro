export type CountRead = {
  ok: boolean;
  count: number | null;
};

export type ScoreRead = {
  ok: boolean;
  scores: Array<number | null> | null;
};

export type WeeklyRecapCard = {
  contentType: "weekly_recap";
  kicker: string;
  title: string;
  value?: string;
  subtitle: string;
};

export type WeeklyRecapResult =
  | { kind: "unread" }
  | { kind: "empty" }
  | { kind: "ready"; card: WeeklyRecapCard };

function confirmedCount(read: CountRead): number | null {
  if (!read.ok || read.count == null || !Number.isInteger(read.count) || read.count < 0) {
    return null;
  }
  return read.count;
}

function confirmedAverage(read: ScoreRead): number | null | "unread" {
  if (!read.ok || read.scores == null) return "unread";
  const numeric = read.scores.filter(
    (score): score is number => typeof score === "number" && Number.isFinite(score),
  );
  if (read.scores.some((score) => score == null || !Number.isFinite(score))) {
    return numeric.length > 0 ? Math.round(numeric.reduce((sum, score) => sum + score, 0) / numeric.length) : "unread";
  }
  if (numeric.length === 0) return null;
  return Math.round(numeric.reduce((sum, score) => sum + score, 0) / numeric.length);
}

/** Monta o card só com contagens confirmadas. Falha não vira zero. */
export function weeklyRecapFromReads(
  workouts: CountRead,
  records: CountRead,
  scores: ScoreRead,
): WeeklyRecapResult {
  const workoutCount = confirmedCount(workouts);
  const recordCount = confirmedCount(records);
  const average = confirmedAverage(scores);
  if (workoutCount == null || recordCount == null || average === "unread") {
    return { kind: "unread" };
  }

  if (workoutCount === 0 && recordCount === 0 && average == null) {
    return { kind: "empty" };
  }

  const parts: string[] = [];
  if (workoutCount > 0) {
    parts.push(`${workoutCount} treino${workoutCount > 1 ? "s" : ""} concluído${workoutCount > 1 ? "s" : ""}`);
  }
  if (recordCount > 0) {
    parts.push(`${recordCount} novo${recordCount > 1 ? "s" : ""} recorde${recordCount > 1 ? "s" : ""}`);
  }

  return {
    kind: "ready",
    card: {
      contentType: "weekly_recap",
      kicker: "Resumo da semana",
      title: workoutCount > 0
        ? `${workoutCount} treino${workoutCount > 1 ? "s" : ""}`
        : recordCount > 0
          ? `${recordCount} recorde${recordCount > 1 ? "s" : ""}`
          : "Sync Score",
      value: average != null ? `${average}/100` : undefined,
      subtitle: parts.length > 0 ? parts.join(" · ") : "Sync Score médio da semana",
    },
  };
}
