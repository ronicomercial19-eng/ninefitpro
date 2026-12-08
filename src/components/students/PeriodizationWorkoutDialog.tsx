import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { professorAI } from "@/services/professorAI";
import { businessDate } from "@/services/dailyContextRules";
import { confirmedPhaseWorkout, periodizationPhases } from "@/lib/periodizationWorkout";
import { toast } from "sonner";
import { TrainingTechniquePicker } from "./TrainingTechniquePicker";

export type WorkoutPeriodization = { id: string; annual_goal: string | null; mesocycles: unknown; updated_at: string };

export function PeriodizationWorkoutDialog({ studentId, studentName, plan, onClose, onSuccess }: {
  studentId: string; studentName: string; plan: WorkoutPeriodization; onClose: () => void; onSuccess: () => void;
}) {
  const phases = periodizationPhases(plan.mesocycles);
  const [phaseIndex, setPhaseIndex] = useState("");
  const [techniqueIds, setTechniqueIds] = useState<string[]>([]);
  const [date, setDate] = useState(businessDate);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retryingPublication, setRetryingPublication] = useState(false);
  const lock = useRef(false);
  // Retain the exact payload and request ID when a publication response is lost.
  const prepared = useRef<ReturnType<typeof confirmedPhaseWorkout> | null>(null);
  const requestId = useRef(crypto.randomUUID());
  const qc = useQueryClient();
  const phase = phases.find(item => String(item.index) === phaseIndex);

  async function generate() {
    if (lock.current || !phase || date < businessDate()) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const selection = { planId: plan.id, phaseIndex: phase.index, date, revision: plan.updated_at };
      if (!prepared.current) {
        const { data: existing, error: lookupError } = await supabase.from("daily_workouts")
          .select("id").eq("athlete_id", studentId).eq("workout_date", date).limit(1);
        if (lookupError) throw lookupError;
        if (existing?.length) throw new Error("Já existe um treino nesta data. Escolha outra data ou revise o treino no SmartTreino.");
        const result = await professorAI(studentId, "draft_training", undefined, [], undefined, selection, undefined, techniqueIds);
        prepared.current = confirmedPhaseWorkout(result, selection);
        setRetryingPublication(true);
      }
      const { data, error: publishError } = await supabase.rpc("fn_professor_publish_workout", {
        p_athlete_id: studentId, p_date: date, p_title: prepared.current.title,
        p_exercises: prepared.current.exercises.map(exercise => ({ ...exercise })), p_request_id: requestId.current,
        p_expected_updated_at: null,
      });
      if (publishError) throw publishError;
      if (!(data as { saved?: boolean; athlete_id?: string })?.saved
        || (data as { athlete_id?: string })?.athlete_id !== studentId) throw new Error("Publicação não confirmada. Tente publicar novamente.");
      void qc.invalidateQueries({ queryKey: ["coach-student-context"] });
      window.dispatchEvent(new Event("9fit:workout-updated"));
      toast.success(`Treino publicado para ${studentName}. Já disponível no Train na data escolhida.`);
      onSuccess();
      onClose();
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : String((failure as { message?: string })?.message || "Falha ao gerar o treino.");
      setError(/prescription_changed_reload|workout_already_started/.test(message)
        ? "A data já possui um treino ou uma execução iniciada. Feche esta janela e escolha outra data."
        : message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !lock.current) onClose(); }}>
    <DialogContent className="max-h-[90vh] overflow-y-auto" onEscapeKeyDown={event => { if (busy) event.preventDefault(); }} onPointerDownOutside={event => { if (busy) event.preventDefault(); }}>
      <DialogHeader>
        <DialogTitle>Atribuir treino por periodização</DialogTitle>
        <DialogDescription>{studentName} · Selecione a fase. Ao gerar, o treino será publicado diretamente no Train do aluno.</DialogDescription>
      </DialogHeader>
      <p className="text-sm">Objetivo: {plan.annual_goal || "Conforme periodização"}</p>
      <label className="space-y-2 text-sm">Fase da periodização
        <select className="block min-h-11 w-full rounded border bg-background p-2" value={phaseIndex} disabled={busy || retryingPublication} onChange={event => setPhaseIndex(event.target.value)}>
          <option value="">Selecione uma fase</option>
          {phases.map(item => <option key={item.index} value={item.index}>{item.index + 1} · {item.label}</option>)}
        </select>
      </label>
      {phase && <dl className="grid grid-cols-2 gap-2 rounded border p-3 text-sm">
        {[["weeks", "Semanas"], ["sets_range", "Séries"], ["reps_range", "Repetições"], ["rpe_cap", "RPE máximo"]].map(([key, label]) => {
          const value = phase.parameters[key];
          return value == null ? null : <div key={key}><dt className="text-muted-foreground">{label}</dt><dd>{String(value)}</dd></div>;
        })}
      </dl>}
      <label className="space-y-2 text-sm">Data do treino
        <input type="date" className="block min-h-11 w-full rounded border bg-background p-2" min={businessDate()} value={date} disabled={busy || retryingPublication} onChange={event => setDate(event.target.value)} />
      </label>
      <TrainingTechniquePicker value={techniqueIds} onChange={setTechniqueIds} disabled={busy || retryingPublication} />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button disabled={busy || !phase || !date || date < businessDate()} onClick={() => void generate()}>
        {busy ? "Gerando e publicando…" : retryingPublication ? "Tentar publicar novamente" : "Gerar treino e disponibilizar ao aluno"}
      </Button>
    </DialogContent>
  </Dialog>;
}
