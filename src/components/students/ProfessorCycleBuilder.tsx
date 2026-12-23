import { useRef, useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useProfessorWorkspace } from "@/contexts/ProfessorWorkspace";
import { supabase } from "@/integrations/supabase/client";
import { businessDate } from "@/services/dailyContextRules";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ProfessorPrescription } from "./ProfessorPrescription";
import { periodizationPhases, resolvePhaseIndex } from "@/lib/periodizationWorkout";
import { cycleWeek, cycleDayRevision, cycleDayApproved, cycleWeekApproved, type CycleDraft } from "@/lib/cycleReview";
import { toast } from "sonner";

export function ProfessorCycleBuilder({ openReviewRequest = 0 }: { openReviewRequest?: number } = {}) {
  const w = useProfessorWorkspace();
  return w.selected ? <Builder key={w.selected.id} athleteId={w.selected.id} name={w.selected.name} openReviewRequest={openReviewRequest} />
    : <p>Selecione o aluno para publicar um ciclo.</p>;
}

function Builder({ athleteId, name, openReviewRequest }: { athleteId: string; name: string; openReviewRequest: number }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [start, setStart] = useState(businessDate);
  const [weeks, setWeeks] = useState(4);
  const [title, setTitle] = useState("Ciclo de acompanhamento");
  const [phaseIndex, setPhaseIndex] = useState("");
  const [approvals, setApprovals] = useState<Record<string, string>>({});
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editorBusy, setEditorBusy] = useState(false);
  const [dayIndex, setDayIndex] = useState<number | null>(null);
  const [published, setPublished] = useState(false);
  const writing = useRef(false);
  const alive = useRef(true);
  const receipt = useRef<{ fingerprint: string; id: string } | null>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { if (openReviewRequest) setDayIndex(0); }, [openReviewRequest]);
  const days = cycleWeek(start);
  const queryKey = ["cycle-week-drafts", user?.id, athleteId, start];
  const q = useQuery({
    queryKey, enabled: !!user, refetchInterval: 10000,
    queryFn: async ({ signal }) => {
      const { data, error } = await (supabase as any).from("student_workout_drafts")
        .select("id,title,workout_date,updated_at,exercises").eq("author_id", user!.id).eq("athlete_id", athleteId)
        .gte("workout_date", start).lte("workout_date", days[6].date).order("workout_date").abortSignal(signal);
      if (error) throw error;
      return data as CycleDraft[];
    },
  });
  const plan = useQuery({
    queryKey: ["annual-draft-plan", user?.id, athleteId], enabled: !!user,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from("periodization_annual_plans")
        .select("id,annual_goal,mesocycles,updated_at").eq("athlete_id", athleteId).eq("status", "active")
        .order("updated_at", { ascending: false }).limit(1).abortSignal(signal).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const phases = periodizationPhases(plan.data?.mesocycles);
  // Seleção explícita inválida (plano trocou) não cai na fase 0 em silêncio:
  // volta a exigir escolha. Sem seleção, a primeira fase é o padrão visível.
  const selectedPhase = phaseIndex === "" ? phases[0]
    : phases.find(phase => String(phase.index) === resolvePhaseIndex(phases, phaseIndex));
  const phaseKey = selectedPhase?.index;
  useEffect(() => { setApprovals({}); setReviewed(false); }, [start, plan.data?.id, plan.data?.updated_at, phaseKey]);
  useEffect(() => { setReviewed(false); setPublished(false); }, [start, weeks, title, q.data]);
  const drafts = q.data || [];
  const allApproved = !q.isPending && !q.isError && cycleWeekApproved(start, drafts, approvals);
  const approvedCount = days.filter(day => cycleDayApproved(day.date, drafts, approvals)).length;
  const day = dayIndex === null ? null : days[dayIndex];
  const annualSelection = !plan.isError && plan.data && selectedPhase ? { planId: plan.data.id, revision: plan.data.updated_at, phaseIndex: selectedPhase.index } : undefined;

  function completeDay(date: string, updatedDrafts: CycleDraft[], signature: string) {
    const next = { ...approvals, [date]: signature };
    setApprovals(next); setReviewed(false);
    const nextIndex = days.findIndex(item => !cycleDayApproved(item.date, updatedDrafts, next));
    setDayIndex(nextIndex === -1 ? null : nextIndex);
    if (nextIndex === -1) toast.success("Todos os dias foram revisados. Confira o ciclo e autorize a entrega abaixo.");
  }
  function approveDraft(saved: CycleDraft) {
    if (!day || saved.workout_date !== day.date) return;
    const latest = qc.getQueryData<CycleDraft[]>(queryKey) || drafts;
    const updated = [...latest.filter(item => item.workout_date !== saved.workout_date), saved];
    qc.setQueryData(queryKey, updated);
    completeDay(saved.workout_date, updated, cycleDayRevision(saved));
  }
  async function approveRest() {
    if (!day || editorBusy || writing.current || q.isFetching) return;
    writing.current = true; setBusy(true);
    try {
      const { data: publishedSessions, error: publishedError } = await supabase.from("daily_workouts")
        .select("id").eq("athlete_id", athleteId).eq("workout_date", day.date).limit(1);
      if (publishedError) throw publishedError;
      if (publishedSessions?.length) throw new Error("Este dia já possui uma sessão publicada. Escolha outro período para confirmar descanso sem alterar o treino existente.");
      const existing = drafts.find(item => item.workout_date === day.date);
      if (existing) {
        const { data, error } = await (supabase as any).from("student_workout_drafts").delete()
          .eq("id", existing.id).eq("author_id", user!.id).eq("athlete_id", athleteId)
          .eq("updated_at", existing.updated_at).select("id");
        if (error) throw error;
        if (!data?.length) throw new Error("O rascunho mudou. Atualize este dia antes de definir descanso.");
      }
      const fresh = await q.refetch();
      if (fresh.isError || fresh.data?.some(item => item.workout_date === day.date)) throw new Error("Não foi possível confirmar o descanso. Atualize o dia.");
      if (alive.current) completeDay(day.date, fresh.data || [], "rest");
    } catch (error) { if (alive.current) toast.error((error as Error).message); }
    finally { writing.current = false; if (alive.current) setBusy(false); }
  }
  async function publish() {
    if (writing.current || !reviewed || !allApproved || !drafts.length || !annualSelection) return;
    writing.current = true; setBusy(true);
    try {
      const fresh = await q.refetch();
      if (fresh.isError || !fresh.data?.length || !cycleWeekApproved(start, fresh.data, approvals)) {
        setReviewed(false); throw new Error("A semana mudou. Revise novamente os dias pendentes antes de autorizar.");
      }
      const payload = { p_athlete_id: athleteId, p_start: start, p_weeks: weeks, p_title: title,
        p_drafts: fresh.data.map(draft => ({ draft_id: draft.id, updated_at: draft.updated_at, weekday: days.find(item => item.date === draft.workout_date)!.weekday })) };
      const fingerprint = JSON.stringify(payload);
      if (receipt.current?.fingerprint !== fingerprint) receipt.current = { fingerprint, id: crypto.randomUUID() };
      const { data, error } = await supabase.rpc("fn_professor_publish_cycle" as any, { ...payload, p_request_id: receipt.current.id });
      if (error) throw error;
      if (!(data as any)?.saved || (data as any)?.athlete_id !== athleteId) throw new Error("Publicação não confirmada");
      if (!alive.current) return;
      setReviewed(false); setPublished(true);
      toast.success(`Ciclo autorizado para ${name}: ${(data as any).sessions} sessões.`);
      void qc.invalidateQueries({ queryKey: ["student-training-cycles"] });
      void qc.invalidateQueries({ queryKey: ["coach-student-context"] });
      window.dispatchEvent(new Event("9fit:workout-updated"));
    } catch (error) { if (alive.current) toast.error("Não foi possível publicar o ciclo. " + (error as Error).message); }
    finally { writing.current = false; if (alive.current) setBusy(false); }
  }

  return <section className="space-y-4 rounded-xl border bg-card p-5">
    <header><h2 className="text-xl font-semibold">Preparar e autorizar ciclo · {name}</h2>
      <p className="text-sm text-muted-foreground">Atribua e aprove um dia por vez. Ao terminar, confira a semana preenchida e autorize a entrega ao aluno.</p></header>
    <div className="grid gap-3 sm:grid-cols-[1fr_6rem_2fr]">
      <label className="text-sm">Início<input aria-label="Início do ciclo" className="block min-h-11 w-full rounded border bg-background p-2" type="date" min={businessDate()} value={start} disabled={busy || dayIndex !== null} onChange={event => { if (event.target.value) setStart(event.target.value); }} /></label>
      <label className="text-sm">Semanas<input aria-label="Semanas do ciclo" className="block min-h-11 w-full rounded border bg-background p-2" type="number" min={1} max={12} value={weeks} disabled={busy || dayIndex !== null} onChange={event => setWeeks(Number(event.target.value))} /></label>
      <label className="text-sm">Nome<input aria-label="Nome do ciclo" className="block min-h-11 w-full rounded border bg-background p-2" maxLength={120} value={title} disabled={busy || dayIndex !== null} onChange={event => setTitle(event.target.value)} /></label>
    </div>
    {plan.isPending ? <p role="status">Carregando ciclo e fase…</p> : plan.isError ? <Button variant="outline" onClick={() => void plan.refetch()}>Tentar carregar a fase novamente</Button>
      : !selectedPhase ? <p role="alert">Atribua uma periodização ativa com fases antes de preparar o ciclo.</p>
      : <div className="rounded-lg border p-3"><p className="text-sm">Objetivo: {plan.data?.annual_goal || "Conforme periodização"}</p>
        <label className="block text-sm">Fase para esta semana<select aria-label="Fase para esta semana" className="mt-1 min-h-11 w-full rounded border bg-background p-2" value={selectedPhase.index} disabled={busy || dayIndex !== null} onChange={event => setPhaseIndex(event.target.value)}>{phases.map(phase => <option key={phase.index} value={phase.index}>{phase.index + 1} · {phase.label}</option>)}</select></label></div>}
    <Button disabled={busy || q.isPending || q.isError || !annualSelection} onClick={() => { const index = days.findIndex(item => !cycleDayApproved(item.date, drafts, approvals)); setDayIndex(index < 0 ? 0 : index); }}>Atribuir e revisar treinos por dia</Button>
    <p className="text-sm" aria-live="polite">{approvedCount}/7 dias aprovados</p>
    {q.isError ? <p role="alert">Falha ao carregar rascunhos. <button className="underline" onClick={() => void q.refetch()}>Tentar novamente</button></p>
      : q.isPending ? <p role="status">Carregando semana…</p>
      : <div className="grid gap-2 md:grid-cols-2" aria-label="Resumo do ciclo para autorização">
        {days.map((item, index) => {
          const draft = drafts.find(entry => entry.workout_date === item.date);
          const approved = cycleDayApproved(item.date, drafts, approvals);
          return <article key={item.date} className="space-y-2 rounded-lg border p-3">
            <h3 className="text-sm font-semibold">{item.label} · {item.date}</h3>
            <p className="text-sm">{draft ? `${draft.title} · ${draft.exercises.length} exercícios` : approved ? "Descanso confirmado" : "Definir treino ou descanso"}</p>
            <p className={approved ? "text-xs text-primary" : "text-xs text-muted-foreground"}>{approved ? "Aprovado" : "Revisão pendente"}</p>
            {draft && <details className="text-xs"><summary>Ver parâmetros do treino</summary>{draft.exercises.map((exercise: any, i) => <p key={i}>{exercise.name || exercise.exercise_id} · {exercise.sets} × {exercise.reps_range} · {exercise.rest_seconds}s · {exercise.notes}</p>)}</details>}
            <Button variant="outline" disabled={busy || !annualSelection} onClick={() => setDayIndex(index)}>Revisar este dia</Button>
          </article>;
        })}
      </div>}
    <footer className="space-y-3 border-t pt-4">
      <p className="text-sm text-muted-foreground">O ciclo repetirá a semana revisada por {weeks} semanas, sem aumentar cargas automaticamente. Sessões existentes são preservadas; conflito cancela toda a publicação.</p>
      {!allApproved && <p className="text-sm">Aprove os sete dias, incluindo os descansos, para liberar a autorização.</p>}
      {allApproved && !drafts.length && <p className="text-sm">Inclua ao menos um dia de treino para publicar este ciclo.</p>}
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={reviewed} disabled={busy || !allApproved || published} onChange={event => setReviewed(event.target.checked)} />Conferi todos os dias, a fase, o período e as restrições de {name}. Autorizo a entrega deste ciclo.</label>
      <Button disabled={busy || published || !reviewed || !allApproved || !drafts.length || !annualSelection || !title.trim() || !Number.isInteger(weeks) || weeks < 1 || weeks > 12 || start < businessDate()} onClick={() => void publish()}>{busy ? "Publicando ciclo…" : published ? "Ciclo autorizado" : "Autorizar e publicar ciclo no planejamento do aluno"}</Button>
    </footer>
    <Dialog open={dayIndex !== null} onOpenChange={open => { if (!open && !busy && !editorBusy) setDayIndex(null); }}>
      <DialogContent className="max-h-[92dvh] max-w-4xl overflow-y-auto" onEscapeKeyDown={event => { if (busy || editorBusy) event.preventDefault(); }} onPointerDownOutside={event => { if (busy || editorBusy) event.preventDefault(); }}>
        <DialogHeader><DialogTitle>{day && `${day.label} · ${day.date}`} · {name}</DialogTitle><DialogDescription>Dia {(dayIndex ?? 0) + 1} de 7 · {selectedPhase?.label || "Carregando fase"}. A aprovação deste dia salva um rascunho; a publicação depende da autorização final.</DialogDescription></DialogHeader>
        <nav className="flex flex-wrap items-center justify-between gap-2" aria-label="Navegação da revisão diária">
          <Button variant="outline" disabled={busy || editorBusy || dayIndex === 0} onClick={() => setDayIndex(index => Math.max(0, (index ?? 0) - 1))}>Dia anterior</Button>
          <span className="text-sm">{approvedCount}/7 aprovados</span>
          <Button variant="outline" disabled={busy || editorBusy || dayIndex === 6} onClick={() => setDayIndex(index => Math.min(6, (index ?? 0) + 1))}>Próximo dia</Button>
        </nav>
        <Button variant="outline" disabled={busy || editorBusy || q.isFetching || q.isError} onClick={() => void approveRest()}>Definir e aprovar descanso neste dia</Button>
        {day && !q.isPending && !q.isError && annualSelection && <ProfessorPrescription key={athleteId + day.date + annualSelection.planId + annualSelection.revision + annualSelection.phaseIndex} embedded draftOnly initialDate={day.date} initialAnnualSelection={annualSelection} onDraftApproved={approveDraft} onBusyChange={setEditorBusy} />}
        {(q.isPending || plan.isPending) && <p role="status">Preparando o dia selecionado…</p>}
      </DialogContent>
    </Dialog>
  </section>;
}
