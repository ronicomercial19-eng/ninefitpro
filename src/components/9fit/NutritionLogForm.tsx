import { saveNutritionLog } from "@/services/nutritionLog";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Plus, Utensils, Sparkles, Camera } from "lucide-react";

interface NutritionLogFormProps {
  open: boolean;
  onClose: () => void;
  athleteId: string;
  onSaved: () => void;
  meal?: { id: string; meal_name: string; calories: number | null; protein: number | null; carbs: number | null; fat: number | null; adherence_status?: string | null } | null;
  date?: string;
}

const QUICK_MEALS = [
  { name: "Café da Manhã", calories: 350, protein: 20, carbs: 45, fat: 12 },
  { name: "Almoço", calories: 600, protein: 40, carbs: 70, fat: 20 },
  { name: "Lanche", calories: 200, protein: 15, carbs: 25, fat: 8 },
  { name: "Jantar", calories: 500, protein: 35, carbs: 55, fat: 18 },
];

export function NutritionLogForm({ open, onClose, athleteId, onSaved, meal, date }: NutritionLogFormProps) {
  const [mealName, setMealName] = useState("");
  const [calories, setCalories] = useState(0);
  const [protein, setProtein] = useState(0);
  const [carbs, setCarbs] = useState(0);
  const [fat, setFat] = useState(0);
  const [adherenceStatus, setAdherenceStatus] = useState<'on_plan' | 'off_plan' | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(()=>{if(open){setMealName(meal?.meal_name ?? '');setCalories(Number(meal?.calories ?? 0));setProtein(Number(meal?.protein ?? 0));setCarbs(Number(meal?.carbs ?? 0));setFat(Number(meal?.fat ?? 0));setAdherenceStatus((meal?.adherence_status as 'on_plan' | 'off_plan' | null) ?? null);}},[open,meal?.id,meal?.meal_name,meal?.calories,meal?.protein,meal?.carbs,meal?.fat,meal?.adherence_status]);

  const handleQuickFill = (meal: typeof QUICK_MEALS[0]) => {
    setMealName(meal.name);
    setCalories(meal.calories);
    setProtein(meal.protein);
    setCarbs(meal.carbs);
    setFat(meal.fat);
  };

  const handleSave = async () => {
    if (!mealName.trim()) {
      toast.error("Informe o nome da refeição");
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      if([calories,protein,carbs,fat].some(v=>!Number.isFinite(v)||v<0))throw new Error('Revise os valores');
      if(meal){
        const {error}=await supabase.from('nutrition_logs').update({meal_name:mealName.trim(),calories,protein,carbs,fat,adherence_status:adherenceStatus}).eq('id',meal.id).eq('athlete_id',athleteId).select('id').single();
        if(error)throw error;
        window.dispatchEvent(new Event('9fit:nutrition-updated'));
        window.dispatchEvent(new Event('9fit:sync_updated'));
      }else {
        const saved = await saveNutritionLog({ athlete_id: athleteId, meal_name: mealName.trim(), calories, protein, carbs, fat, date, adherence_status: adherenceStatus });
        toast.success(saved && 'queued' in saved && saved.queued
          ? "Sem conexão: refeição salva neste aparelho, sincroniza ao voltar o sinal."
          : "Refeição registrada! 🥗");
      }
      if (meal) toast.success("Refeição registrada! 🥗");
      onSaved();
      onClose();
      // Reset
      setMealName("");
      setCalories(0);
      setProtein(0);
      setCarbs(0);
      setFat(0);
    } catch {
      toast.error("Erro ao registrar refeição");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="nine-brand bg-background border-border max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground">
            <Utensils className="w-5 h-5 text-primary" />
            {meal ? 'Editar refeição' : 'Registrar Refeição'}
          </DialogTitle>
        </DialogHeader>

        {/* Scanner de Alimentos IA — fundo e texto explícitos: o texto nunca pode ficar da mesma cor do fundo */}
        <button
          type="button"
          onClick={() => {
            onClose();
            window.dispatchEvent(new CustomEvent("9fit:open-food-scanner"));
          }}
          className="flex w-full min-h-12 items-center justify-between gap-3 rounded-xl border border-primary/40 bg-card px-3 py-2.5 text-left text-xs font-semibold text-foreground transition-colors active:bg-primary/15"
        >
          <span className="flex items-center gap-2 text-primary">
            <Camera className="h-4 w-4 shrink-0" />
            Escanear prato ou rótulo com a câmera
          </span>
          <span className="shrink-0 text-[10px] text-muted-foreground">Abrir →</span>
        </button>

        {/* Assistente RON Concierge */}
        <button
          type="button"
          onClick={() => {
            onClose();
            window.dispatchEvent(
              new CustomEvent("9fit:open-ron-concierge", {
                detail: { prompt: "Quero registrar uma refeição e conferir o balanço de macronutrientes do dia." }
              })
            );
          }}
          className="flex w-full min-h-12 items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-left text-xs font-semibold text-foreground transition-colors active:bg-primary/15"
        >
          <span className="flex items-center gap-2 text-primary">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            Ditar por voz ou pedir sugestão ao RON IA
          </span>
          <span className="shrink-0 text-[10px] text-muted-foreground">Abrir →</span>
        </button>

        <p className="text-xs text-muted-foreground">Os atalhos preenchem estimativas. Revise as quantidades e os nutrientes antes de salvar.</p>
        {/* Quick meals */}
        <div className="flex flex-wrap gap-2">
          {QUICK_MEALS.map((meal) => (
            <button
              key={meal.name}
              type="button"
              onClick={() => handleQuickFill(meal)}
              className={`nine-cut border px-3 py-2 text-[11px] transition-colors ${mealName === meal.name ? "border-primary bg-primary/10 text-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground"}`}
            >
              {meal.name}
            </button>
          ))}
        </div>

        <div className="space-y-4">
          <div>
            <Label className="text-xs uppercase tracking-wider">Nome da Refeição</Label>
            <Input value={mealName} onChange={(e) => setMealName(e.target.value)} placeholder="Ex: Almoço" className="bg-card border-border mt-1" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs uppercase tracking-wider">Calorias (kcal)</Label>
              <Input type="number" inputMode="numeric" value={calories} onChange={(e) => setCalories(Number(e.target.value))} className="bg-card border-border mt-1" min={0} />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider">Proteína (g)</Label>
              <Input type="number" inputMode="numeric" value={protein} onChange={(e) => setProtein(Number(e.target.value))} className="bg-card border-border mt-1" min={0} />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider">Carboidrato (g)</Label>
              <Input type="number" inputMode="numeric" value={carbs} onChange={(e) => setCarbs(Number(e.target.value))} className="bg-card border-border mt-1" min={0} />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider">Gordura (g)</Label>
              <Input type="number" inputMode="numeric" value={fat} onChange={(e) => setFat(Number(e.target.value))} className="bg-card border-border mt-1" min={0} />
            </div>
          </div>

          <div>
            <Label className="text-xs uppercase tracking-wider">Relação com seu plano (opcional)</Label>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button type="button" variant={adherenceStatus === 'on_plan' ? 'default' : 'outline'} size="sm" onClick={() => setAdherenceStatus(adherenceStatus === 'on_plan' ? null : 'on_plan')}>Dentro do plano</Button>
              <Button type="button" variant={adherenceStatus === 'off_plan' ? 'default' : 'outline'} size="sm" onClick={() => setAdherenceStatus(adherenceStatus === 'off_plan' ? null : 'off_plan')}>Fora do plano</Button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Você escolhe se quer classificar; deixar em branco também é válido.</p>
          </div>

          <Button onClick={handleSave} disabled={saving} className="w-full bg-primary text-primary-foreground font-bold">
            {saving ? "Salvando..." : meal ? "Salvar alteração" : "Registrar Refeição"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
