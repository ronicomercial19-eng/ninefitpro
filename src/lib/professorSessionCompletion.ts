export interface PrescribedSession {
  id: string;
  workout_date: string;
  day_name: string | null;
  workout_type: string | null;
}
export interface SessionExecution {
  daily_workout_id: string | null;
  workout_date: string;
  status: string;
  completion_valid: boolean | null;
  professor_confirmed_at?: string | null;
}
export type SessionState = "concluida" | "concluida_professor" | "em_andamento" | "prescrita" | "futura" | "descanso";

const REST = new Set(["rest", "recovery", "descanso"]);

/** Estado honesto de uma sessão prescrita: conclusão só com registro válido. */
export function sessionState(session: PrescribedSession, executions: SessionExecution[], today: string): SessionState {
  if (REST.has((session.workout_type ?? "").toLowerCase())) return "descanso";
  const mine = executions.filter(e => e.daily_workout_id === session.id || e.workout_date === session.workout_date);
  const done = mine.find(e => e.status === "completed" && e.completion_valid === true);
  if (done) return done.professor_confirmed_at ? "concluida_professor" : "concluida";
  if (mine.some(e => e.status === "in_progress")) return "em_andamento";
  return session.workout_date > today ? "futura" : "prescrita";
}

/** Professor só marca sessão passada/hoje, prescrita e ainda sem conclusão válida. */
export function canMarkCompleted(state: SessionState): boolean {
  return state === "prescrita" || state === "em_andamento";
}
