import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { businessDate } from "@/services/dailyContextRules";
import { periodizationPhases } from "@/lib/periodizationWorkout";
import { addWorkoutDays, validateBaseSchedule } from "../../../supabase/functions/_shared/baseWorkoutContract";
import { loadBaseWorkoutCatalog, prepareBaseSession, type PreparedBaseSession } from "@/services/baseWorkoutCatalog";
import { toast } from "sonner";
import { TrainingTechniquePicker } from "./TrainingTechniquePicker";

type Slot = { key: string; modelKey: string; date: string };

export function BaseWorkoutAssignment({ studentId, studentName, onSuccess, onBusyChange }: {
  studentId: string; studentName: string; onSuccess: () => void; onBusyChange: (busy: boolean) => void;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [windowDays, setWindowDays] = useState(7);
  const [start, setStart] = useState(businessDate);
  const [phaseIndex, setPhaseIndex] = useState("");
  const [techniqueIds, setTechniqueIds] = useState<string[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [publicationPending, setPublicationPending] = useState(false);
  const lock = useRef(false);
  const cache = useRef(new Map<string, PreparedBaseSession>());
  const attempt = useRef<{ id: string; signature: string; sessions: PreparedBaseSession[]; start: string; windowDays: number; planId: string; planRevision: string } | null>(null);
  const catalog = useQuery({ queryKey: ["base-workout-catalog", user?.id], enabled: !!user, queryFn: ({ signal }) => loadBaseWorkoutCatalog(signal) });
  const plan = useQuery({
    queryKey: ["student-workout-periodization", user?.id, studentId], enabled: !!user,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from("periodization_annual_plans")
        .select("id,annual_goal,mesocycles,updated_at").eq("athlete_id", studentId).eq("status", "active")
        .order("updated_at", { ascending: false }).limit(1).abortSignal(signal).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const phases = periodizationPhases(plan.data?.mesocycles);
  const categories = [...new Set(catalog.data?.map(item => item.category))].sort();
  const visible = (catalog.data || []).filter(item => (!category || item.category === category)
    && `${item.name} ${item.description}`.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")));
  const models = new Map(catalog.data?.map(item => [item.key, item]));

  function add(modelKey: string) {
    if (slots.length >= windowDays) return;
    const used = new Set(slots.map(slot => slot.date));
    const date = Array.from({ length: windowDays }, (_, i) => addWorkoutDays(start, i)).find(value => !used.has(value));
    if (date) setSlots(old => [...old, { key: crypto.randomUUID(), modelKey, date }]);
  }

  async function assign() {
    if (lock.current || (!attempt.current && (!plan.data || !phases.some(phase => String(phase.index) === phaseIndex)))) return;
    setError("");
    try { if (!attempt.current) validateBaseSchedule(slots, windowDays, start, businessDate()); }
    catch (failure) { setError((failure as Error).message); return; }
    lock.current = true; setBusy(true); onBusyChange(true);
    try {
      const ordered = [...slots].sort((a, b) => a.date.localeCompare(b.date));
      if (!attempt.current) {
        const signature = JSON.stringify([studentId, plan.data.id, plan.data.updated_at, phaseIndex, techniqueIds, windowDays, start, ordered]);
        const { data: conflicts, error: lookupError } = await supabase.from("daily_workouts").select("workout_date")
          .eq("athlete_id", studentId).in("workout_date", ordered.map(slot => slot.date));
        if (lookupError) throw lookupError;
        if (conflicts?.length) throw new Error(`Já existem treinos nas datas: ${conflicts.map(item => item.workout_date).join(", ")}. Escolha outras datas.`);
        const schedule = JSON.stringify(ordered.map(slot => ({ date: slot.date, model: models.get(slot.modelKey)?.name })));
        const prepared: PreparedBaseSession[] = [];
        for (const [index, slot] of ordered.entries()) {
          const model = models.get(slot.modelKey);
          if (!model) throw new Error("Modelo não encontrado. Atualize a base.");
          setProgress(`Ajustando ${index + 1} de ${ordered.length}: ${model.name}`);
          const cacheKey = JSON.stringify([signature, slot.key]);
          let session = cache.current.get(cacheKey);
          if (!session) {
            session = await prepareBaseSession(studentId, model, { planId: plan.data.id, revision: plan.data.updated_at, phaseIndex: Number(phaseIndex), date: slot.date }, schedule, techniqueIds);
            cache.current.set(cacheKey, session);
          }
          prepared.push(session);
        }
        attempt.current = { id: crypto.randomUUID(), signature, sessions: prepared, start, windowDays, planId: plan.data.id, planRevision: plan.data.updated_at };
        setPublicationPending(true);
      }
      setProgress(`Publicando ${attempt.current.sessions.length} sessões para ${studentName}…`);
      const { data, error: publicationError } = await supabase.rpc("fn_professor_assign_base_workouts" as never, {
        p_athlete_id: studentId, p_request_id: attempt.current.id, p_start: attempt.current.start, p_window: attempt.current.windowDays,
        p_plan_id: attempt.current.planId, p_plan_revision: attempt.current.planRevision,
        p_sessions: attempt.current.sessions,
      } as never);
      if (publicationError) throw publicationError;
      const receipt = data as { saved?: boolean; athlete_id?: string; count?: number };
      if (!receipt?.saved || receipt.athlete_id !== studentId || receipt.count !== slots.length) throw new Error("A entrega não foi confirmada. Tente novamente para consultar a mesma atribuição.");
      void qc.invalidateQueries({ queryKey: ["coach-student-context"] });
      window.dispatchEvent(new Event("9fit:workout-updated"));
      toast.success(`${receipt.count} treinos atribuídos a ${studentName}. Disponíveis no Train nas datas selecionadas.`);
      onSuccess();
    } catch (failure) {
      const message = (failure as { message?: string })?.message || "Não foi possível atribuir os modelos.";
      setError(/prescription_changed_reload|workout_already_started/.test(message) ? "Uma das datas já possui treino ou execução. Nenhuma nova sessão deste lote foi publicada. Feche a caixa e escolha outras datas."
        : /annual_plan_changed|base_model_changed/.test(message) ? "A periodização ou um modelo mudou. Nenhum treino deste lote foi publicado. Reabra a caixa e atualize a seleção."
        : message);
    } finally { lock.current = false; setBusy(false); onBusyChange(false); setProgress(""); }
  }

  return <section className="space-y-4" aria-label="Treinos da base">
    <p className="text-sm text-muted-foreground">Protocolos 9x9x9, modelos de treino e templates aprovados. Cada sessão será ajustada à fase escolhida, preferências, PDI e histórico registrados.</p>
    {(catalog.isPending || plan.isPending) && <p role="status">Carregando base e periodização…</p>}
    {(catalog.isError || plan.isError) && <p role="alert">Não foi possível consultar a base ou periodização. <button className="underline" onClick={() => { void catalog.refetch(); void plan.refetch(); }}>Tentar novamente</button></p>}
    {!plan.isPending && !plan.isError && !phases.length && <p role="alert" className="text-sm">Atribua uma periodização ativa com fases para liberar a entrega ajustada.</p>}
    <TrainingTechniquePicker value={techniqueIds} onChange={setTechniqueIds} disabled={busy || publicationPending} />
    <fieldset disabled={busy || publicationPending} className="space-y-4" onChange={() => setError("")}>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">Período<select aria-label="Período" className="mt-1 min-h-11 w-full rounded border bg-background p-2" value={windowDays} onChange={event => { setWindowDays(Number(event.target.value)); setSlots([]); }}><option value={7}>1 semana · até 7</option><option value={30}>1 mês · até 30</option></select></label>
        <label className="text-sm">Data inicial<Input type="date" min={businessDate()} value={start} onChange={event => { setStart(event.target.value); setSlots([]); }} /></label>
      </div>
      <label className="block text-sm">Fase para ajustar as sessões<select aria-label="Fase para ajustar as sessões" className="mt-1 min-h-11 w-full rounded border bg-background p-2" value={phaseIndex} onChange={event => setPhaseIndex(event.target.value)}><option value="">Selecione a fase</option>{phases.map(phase => <option key={phase.index} value={phase.index}>{phase.index + 1} · {phase.label}</option>)}</select></label>
      <label className="block text-sm">Categoria<select aria-label="Categoria" className="mt-1 min-h-11 w-full rounded border bg-background p-2" value={category} onChange={event => setCategory(event.target.value)}><option value="">Todas as categorias</option>{categories.map(value => <option key={value}>{value}</option>)}</select></label>
      <Input aria-label="Buscar modelos da base" placeholder="Buscar protocolo, modelo ou método" value={search} onChange={event => setSearch(event.target.value)} />
      <p className="text-xs text-muted-foreground">{visible.length} {visible.length === 1 ? "modelo encontrado" : "modelos encontrados"} · {slots.length}/{windowDays} sessões selecionadas</p>
      <div className="max-h-64 space-y-2 overflow-y-auto rounded border p-2">
        {!catalog.isPending && !catalog.isError && !visible.length && <p className="p-2 text-sm">Nenhum modelo nesta busca.</p>}
        {visible.map(model => <div key={model.key} className="flex items-center gap-2 border-b p-2 last:border-0">
          <div className="min-w-0 flex-1"><p className="text-sm font-medium">{model.name}</p><p className="text-xs text-muted-foreground">{model.category}</p><p className="line-clamp-2 text-xs text-muted-foreground">{model.description}</p></div>
          <div className="flex items-center gap-2"><button type="button" className="min-h-11 min-w-8 rounded border" aria-label={`Remover sessão de ${model.name}`} disabled={!slots.some(slot => slot.modelKey === model.key)} onClick={() => setSlots(old => { const index = old.reduce((found, slot, i) => slot.modelKey === model.key ? i : found, -1); return old.filter((_, i) => i !== index); })}>−</button><span aria-label={`Quantidade de ${model.name}`}>{slots.filter(slot => slot.modelKey === model.key).length}</span><button type="button" className="min-h-11 min-w-8 rounded border" aria-label={`Adicionar sessão de ${model.name}`} disabled={slots.length >= windowDays || !start} onClick={() => add(model.key)}>+</button></div>
        </div>)}
      </div>
      {slots.length > 0 && <div className="space-y-2"><h3 className="text-sm font-semibold">Datas dos treinos · ajuste os dias de descanso</h3>{slots.map((slot, index) => <div key={slot.key} className="flex items-center gap-2"><span className="min-w-0 flex-1 text-xs">{index + 1}. {models.get(slot.modelKey)?.name}</span><Input aria-label={`Data da sessão ${index + 1}`} className="w-40" type="date" min={start} max={start ? addWorkoutDays(start, windowDays - 1) : undefined} value={slot.date} onChange={event => setSlots(old => old.map(item => item.key === slot.key ? { ...item, date: event.target.value } : item))} /><button type="button" aria-label={`Remover sessão ${index + 1}`} onClick={() => setSlots(old => old.filter(item => item.key !== slot.key))}>×</button></div>)}</div>}
    </fieldset>
    {busy && <p role="status" aria-live="polite" className="text-sm">{progress}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button className="w-full" disabled={busy || !slots.length || (!publicationPending && (phaseIndex === "" || !plan.data || catalog.isError || plan.isError || plan.isFetching))} onClick={() => void assign()}>{busy ? "Ajustando e atribuindo…" : publicationPending ? "Tentar concluir a mesma atribuição" : slots.length ? `Atribuir ${slots.length} treinos ajustados` : "Selecione os modelos para atribuir"}</Button>
  </section>;
}
