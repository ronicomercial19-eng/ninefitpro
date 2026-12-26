// Fila offline genérica (registros que não são treino).
// O treino já tem fila própria em workoutOffline.ts; aqui entram registros
// simples e idempotentes, hoje a refeição (nutrition_logs com id do cliente,
// então reenviar após resposta perdida não duplica: PK repetida = já gravado).
export type NutritionLogPayload = {
  athlete_id: string;
  meal_name: string;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  date: string;
  adherence_status?: 'on_plan' | 'off_plan' | null;
};

export type OfflineOperation = {
  id: string;
  kind: 'nutrition_log';
  userId: string;
  createdAt: number;
  payload: NutritionLogPayload;
};

export const OFFLINE_QUEUE_EVENT = '9fit:offline-queue';
const prefix = '9fit:offline-queue:v1:';
export const OFFLINE_QUEUE_CAP = 500;

export function parseOfflineQueue(raw: string | null, userId: string): OfflineOperation[] {
  try {
    const data = JSON.parse(raw || '[]');
    if (!Array.isArray(data)) return [];
    return data.filter(
      (op): op is OfflineOperation =>
        !!op && op.kind === 'nutrition_log' && op.userId === userId &&
        typeof op.id === 'string' && !!op.payload && typeof op.payload.athlete_id === 'string',
    );
  } catch {
    return [];
  }
}

export function enqueueOperation(list: OfflineOperation[], op: OfflineOperation): OfflineOperation[] {
  const next = list.filter((item) => item.id !== op.id);
  next.push(op);
  if (next.length > OFFLINE_QUEUE_CAP) throw new Error('Sincronize os registros pendentes antes de continuar.');
  return next;
}

export function isNetworkFailure(error: unknown, online: boolean): boolean {
  if (!online) return true;
  const message = error instanceof Error ? error.message : String((error as { message?: string })?.message || '');
  return /failed to fetch|network|load failed|timeout|aborted/i.test(message);
}

export function readOfflineQueue(userId: string): OfflineOperation[] {
  try {
    return parseOfflineQueue(localStorage.getItem(prefix + userId), userId);
  } catch {
    return [];
  }
}

function writeOfflineQueue(userId: string, list: OfflineOperation[]) {
  localStorage.setItem(prefix + userId, JSON.stringify(list));
  window.dispatchEvent(new Event(OFFLINE_QUEUE_EVENT));
}

export function queueNutritionLog(userId: string, payload: NutritionLogPayload): OfflineOperation {
  const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `offline-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const op: OfflineOperation = { id, kind: 'nutrition_log', userId, createdAt: Date.now(), payload };
  writeOfflineQueue(userId, enqueueOperation(readOfflineQueue(userId), op));
  return op;
}

export function acknowledgeOfflineOperation(userId: string, id: string) {
  writeOfflineQueue(userId, readOfflineQueue(userId).filter((op) => op.id !== id));
}
