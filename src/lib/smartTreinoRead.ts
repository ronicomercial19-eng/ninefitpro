export type ConfirmedRead<T> =
  | { state: "loading" }
  | { state: "unread" }
  | { state: "stale"; value: T }
  | { state: "ready"; value: T };

/** Falha de leitura não apaga a última lista confirmada nem vira lista vazia. */
export function confirmedRead<T>(
  data: T | undefined,
  isPending: boolean,
  isError: boolean,
): ConfirmedRead<T> {
  if (isPending || (data === undefined && !isError)) return { state: "loading" };
  if (data === undefined) return { state: "unread" };
  if (isError) return { state: "stale", value: data };
  return { state: "ready", value: data };
}
