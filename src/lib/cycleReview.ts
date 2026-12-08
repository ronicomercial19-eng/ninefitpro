import { addWorkoutDays } from "../../supabase/functions/_shared/baseWorkoutContract";

export type CycleDraft = { id: string; title: string; workout_date: string; updated_at: string; exercises: unknown[] };
export function cycleWeek(start: string) {
  return Array.from({ length: 7 }, (_, index) => {
    const date = addWorkoutDays(start, index);
    const parsed = new Date(`${date}T12:00:00Z`);
    return { date, weekday: parsed.getUTCDay() || 7,
      label: parsed.toLocaleDateString("pt-BR", { timeZone: "UTC", weekday: "long" }) };
  });
}
export function cycleDayRevision(draft?: CycleDraft) {
  return draft ? JSON.stringify([draft.id, draft.updated_at, draft.title, draft.exercises]) : "rest";
}
export function cycleDayApproved(date: string, drafts: CycleDraft[], approvals: Record<string, string>) {
  return approvals[date] === cycleDayRevision(drafts.find(draft => draft.workout_date === date));
}
export function cycleWeekApproved(start: string, drafts: CycleDraft[], approvals: Record<string, string>) {
  return cycleWeek(start).every(day => cycleDayApproved(day.date, drafts, approvals));
}
