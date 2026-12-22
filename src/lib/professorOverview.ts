import { trainingFollowUp } from "./trainingFollowUp";
export interface CoachOverviewRow {
  id: string;
  name: string;
  active: boolean;
  goal: string | null;
  completed_workouts: number;
  prescribed_sessions: number;
  avg_rpe: number | null;
  duration_minutes: number;
  assignments: Array<{
    student_id: string;
    end_date: string | null;
    is_active: boolean;
  }>;
}
export function summarizeOverview(rows: CoachOverviewRow[], today: string) {
  const unique = [...new Map((Array.isArray(rows) ? rows : []).filter((row) => row && row.id).map((row) => [row.id, row])).values()];
  const active = unique.filter((r) => r.active).length;
  return {
    students: unique.length,
    active,
    // ativos + bloqueados = total, sempre a partir da mesma lista
    blocked: unique.length - active,
    completed: unique.reduce((n, r) => n + (Number(r.completed_workouts) || 0), 0),
    prescribed: unique.reduce((n, r) => n + (Number(r.prescribed_sessions) || 0), 0),
    ...trainingFollowUp(
      unique.map((r) => r.id),
      unique.flatMap((r) => (Array.isArray(r.assignments) ? r.assignments : [])),
      today,
    ),
  };
}
