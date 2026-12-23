// Cache do dia da dieta: última leitura confirmada por atleta+data.
// Sem rede, a tela mostra essa leitura marcada como antiga — nunca zero falso.
export type DietDayCache = {
  athleteId: string;
  date: string;
  savedAt: number;
  mealsConfirmed?: boolean;
  dietsConfirmed?: boolean;
  assignedDiets: unknown[];
  dietMode: 'assigned' | 'self_guided' | 'inactive';
  caloriesGoal: number | null;
  todayMeals: unknown[];
  consumed: { calories: number; protein: number; carbs: number; fat: number };
};

const prefix = '9fit:diet-day:v1:';
const MAX_CACHE_AGE_MS = 48 * 60 * 60_000;

// Remove apenas cópias locais do diário. Registros pendentes seguem na fila.
export function clearDietDayCache(): void {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
    for (const key of keys) if (key?.startsWith(prefix)) localStorage.removeItem(key);
  } catch { /* armazenamento indisponível */ }
}

export function pruneDietDayCache(now = Date.now()): void {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
    for (const key of keys) {
      if (!key?.startsWith(prefix)) continue;
      try {
        const value = JSON.parse(localStorage.getItem(key) || 'null');
        if (!value || !Number.isFinite(value.savedAt) || value.savedAt > now || now - value.savedAt > MAX_CACHE_AGE_MS)
          localStorage.removeItem(key);
      } catch { localStorage.removeItem(key); }
    }
  } catch { /* armazenamento indisponível */ }
}
export const DAY_CACHE_STALE_MS = 15 * 60_000;

export function parseDietDayCache(raw: string | null, athleteId: string, date: string): DietDayCache | undefined {
  try {
    const data = JSON.parse(raw || 'null');
    if (!data || data.athleteId !== athleteId || data.date !== date) return undefined;
    if (!Array.isArray(data.assignedDiets) || !Array.isArray(data.todayMeals)) return undefined;
    return data as DietDayCache;
  } catch {
    return undefined;
  }
}

export function isDayCacheStale(cache: Pick<DietDayCache, 'savedAt'>, now = Date.now()): boolean {
  return now - cache.savedAt > DAY_CACHE_STALE_MS;
}

export function readDietDayCache(athleteId: string, date: string): DietDayCache | undefined {
  try {
    const cache = parseDietDayCache(localStorage.getItem(prefix + athleteId + ':' + date), athleteId, date);
    if (!cache || !Number.isFinite(cache.savedAt) || cache.savedAt > Date.now() || Date.now() - cache.savedAt > MAX_CACHE_AGE_MS) return undefined;
    return cache;
  } catch {
    return undefined;
  }
}

export function writeDietDayCache(cache: DietDayCache) {
  try {
    pruneDietDayCache();
    localStorage.setItem(prefix + cache.athleteId + ':' + cache.date, JSON.stringify(cache));
  } catch {
    // Cache é otimização; quota cheia não pode quebrar o registro.
  }
}
