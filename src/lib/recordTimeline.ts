export type StrengthRecord = { id: string; exercise_name: string; weight_kg: number; recorded_at: string; reps?: number | null; origem?: string | null };
export type TimelineWorkout = { id: string; workout_date: string; duration_minutes: number | null };
export function recordMilestones(rows: StrengthRecord[]) {
  const maxima = new Map<string, number>();
  return [...rows].filter(row => row.exercise_name?.trim() && Number.isFinite(Number(row.weight_kg)) && Number(row.weight_kg) > 0
    && Number.isFinite(Date.parse(row.recorded_at)) && !/estimad|estimated/i.test(row.origem || ""))
    .sort((a, b) => a.recorded_at.localeCompare(b.recorded_at) || a.id.localeCompare(b.id)).filter(row => {
      const key = row.exercise_name.trim().toLocaleLowerCase("pt-BR"), weight = Number(row.weight_kg);
      if (weight <= (maxima.get(key) || 0)) return false; maxima.set(key, weight); return true;
    }).map(row => ({ ...row, weight_kg: Number(row.weight_kg) }));
}
export function timelinePeriod(rows: StrengthRecord[], workouts: TimelineWorkout[], start: string, end: string) {
  const date = (timestamp: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(timestamp));
  const milestones = recordMilestones(rows).filter(row => { const day = date(row.recorded_at); return day >= start && day <= end; });
  const best = new Map<string, StrengthRecord>();
  for (const row of milestones) best.set(row.exercise_name.trim().toLocaleLowerCase("pt-BR"), row);
  const sessions = workouts.filter(row => row.workout_date >= start && row.workout_date <= end);
  const months = new Map<string, number>();
  for (const row of sessions) { const key = row.workout_date.slice(0, 7); months.set(key, (months.get(key) || 0) + 1); }
  return { milestones, records: [...best.values()].sort((a, b) => a.exercise_name.localeCompare(b.exercise_name, "pt-BR")), sessions: sessions.length, months: [...months].sort(([a], [b]) => a.localeCompare(b)) };
}
