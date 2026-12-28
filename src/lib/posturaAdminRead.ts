export type PosturaHistoryState =
  | "needs-student"
  | "loading"
  | "unread"
  | "stale"
  | "ready";

export interface PosturaHistoryView<T> {
  state: PosturaHistoryState;
  scans: T[];
}

/** Histórico postural já lido não some, nem vira "nenhuma avaliação", se a consulta seguinte falha. */
export function posturaHistoryView<T>(args: {
  athleteId: string | null;
  confirmed: { athleteId: string; scans: T[] } | null;
  loading: boolean;
  failed: boolean;
}): PosturaHistoryView<T> {
  if (!args.athleteId) return { state: "needs-student", scans: [] };
  const same =
    args.confirmed?.athleteId === args.athleteId ? args.confirmed.scans : null;
  if (same == null) {
    if (args.failed && !args.loading) return { state: "unread", scans: [] };
    return { state: "loading", scans: [] };
  }
  if (args.failed) return { state: "stale", scans: same };
  return { state: "ready", scans: same };
}

export function posturaHistoryEmpty<T>(view: PosturaHistoryView<T>): boolean {
  return (
    (view.state === "ready" || view.state === "stale") && view.scans.length === 0
  );
}
