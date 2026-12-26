import { supabase } from "@/integrations/supabase/client";
import { businessDate } from '@/services/dailyContextRules';
import { isNetworkFailure, queueNutritionLog } from '@/lib/offlineQueue';

export async function saveNutritionLog(meal: { athlete_id: string; meal_name: string; calories: number | null; protein: number | null; carbs: number | null; fat: number | null; date?: string; adherence_status?: 'on_plan' | 'off_plan' | null }) {
  if (!meal.athlete_id || !meal.meal_name.trim() || [meal.calories, meal.protein, meal.carbs, meal.fat].some(v => v !== null && (!Number.isFinite(v) || v < 0))) throw new Error("Revise o nome e os valores da refeição.");
  const payload = { ...meal, date: meal.date || businessDate() };
  const { data, error } = await supabase.from("nutrition_logs").insert(payload).select().single();
  if (error) {
    // Sem rede, o registro não se perde: entra na fila offline deste aparelho
    // e sincroniza sozinho quando a conexão voltar (id do cliente = sem duplicar).
    if (isNetworkFailure(error, navigator.onLine)) {
      const { data: session } = await supabase.auth.getSession();
      const userId = session.session?.user.id;
      if (userId) {
        const op = queueNutritionLog(userId, payload);
        window.dispatchEvent(new Event("9fit:nutrition-updated"));
        return { ...payload, id: op.id, queued: true };
      }
    }
    throw error;
  }
  window.dispatchEvent(new CustomEvent("9fit:nutrition-updated", { detail: data }));
  // The diary is durable before optional score synchronization begins.
  void supabase.functions.invoke("progress-sync", { body: { kind: "nutrition_log", payload: { ...meal, nutrition_log_id: data.id } } }).then(({ error, data: sync }) => {
    if (error || sync?.success === false) console.warn("Nutrition score synchronization pending", error || sync.error);
    window.dispatchEvent(new Event("9fit:sync_updated"));
  }).catch(error => console.warn("Nutrition score synchronization pending", error));
  return data;
}
