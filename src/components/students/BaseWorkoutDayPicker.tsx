import { useRef, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { loadBaseWorkoutCatalog, prepareBaseSession, type PreparedBaseSession } from "@/services/baseWorkoutCatalog";
import type { PhaseSelection } from "@/lib/periodizationWorkout";
import { toast } from "sonner";

export function BaseWorkoutDayPicker({ athleteId, selection, techniqueIds, disabled, onPrepared, onBusyChange }: {
  athleteId: string; selection?: PhaseSelection; techniqueIds: string[]; disabled: boolean;
  onPrepared: (draft: PreparedBaseSession) => void; onBusyChange: (busy: boolean) => void;
}) {
  const { user } = useAuth();
  const [category, setCategory] = useState("");
  const [modelKey, setModelKey] = useState("");
  const writing = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const catalog = useQuery({ queryKey: ["base-workout-catalog", user?.id], enabled: !!user, queryFn: ({ signal }) => loadBaseWorkoutCatalog(signal) });
  const categories = [...new Set(catalog.data?.map(model => model.category))].sort();
  const visible = (catalog.data || []).filter(model => !category || model.category === category);
  async function load() {
    const model = visible.find(item => item.key === modelKey);
    if (!selection || !model || writing.current || disabled) return;
    writing.current = true; onBusyChange(true);
    try {
      const prepared = await prepareBaseSession(athleteId, model, selection, JSON.stringify([{ date: selection.date, model: model.name }]), techniqueIds);
      if (alive.current) onPrepared(prepared);
    } catch (error) { if (alive.current) toast.error((error as Error).message); }
    finally { writing.current = false; if (alive.current) onBusyChange(false); }
  }
  return <details className="space-y-2 rounded-lg border p-3">
    <summary className="cursor-pointer text-sm font-semibold">Atribuir modelo da base para este dia</summary>
    <p className="text-xs text-muted-foreground">O modelo ajustado entra no editor para sua revisão. Ainda não será entregue ao aluno.</p>
    {catalog.isPending ? <p role="status">Carregando modelos…</p> : catalog.isError ? <button className="text-sm underline" onClick={() => void catalog.refetch()}>Tentar carregar a base novamente</button> : <>
      <label className="block text-sm">Categoria<select aria-label="Categoria do modelo do dia" className="mt-1 min-h-11 w-full rounded border bg-background p-2" disabled={disabled} value={category} onChange={event => { setCategory(event.target.value); setModelKey(""); }}><option value="">Todas</option>{categories.map(value => <option key={value}>{value}</option>)}</select></label>
      <label className="block text-sm">Modelo<select aria-label="Modelo para este dia" className="mt-1 min-h-11 w-full rounded border bg-background p-2" disabled={disabled} value={modelKey} onChange={event => setModelKey(event.target.value)}><option value="">Selecione o modelo</option>{visible.map(model => <option key={model.key} value={model.key}>{model.name}</option>)}</select></label>
      <Button variant="outline" disabled={disabled || !selection || !modelKey} onClick={() => void load()}>Carregar modelo ajustado para revisão</Button>
    </>}
  </details>;
}
