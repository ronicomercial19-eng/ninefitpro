import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { businessDate } from "@/services/dailyContextRules";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { canMarkCompleted, sessionState, type SessionState } from "@/lib/professorSessionCompletion";

const LABEL: Record<SessionState, string> = {
  concluida: "Concluída (registro do aluno)",
  concluida_professor: "Concluída (confirmada pelo professor)",
  em_andamento: "Em andamento no Train",
  prescrita: "Prescrita, sem conclusão registrada",
  futura: "Prescrita para data futura",
  descanso: "Descanso",
};

/**
 * Sessões prescritas recentes com botão de conclusão do professor.
 * Permite registrar a conclusão presencial com confirmação explícita,
 * separada do estado de um compromisso na agenda.
 * Marcar aqui grava proveniência (professor_confirmed_*), sem inventar
 * duração/séries e sem enviar mensagem ao aluno.
 */
export function ProfessorSessionCompletion({ studentId, studentName, focusDate }: { studentId: string; studentName: string; focusDate?: string }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const today = businessDate();
  const [busyId, setBusyId] = useState<string | null>(null);

  const sessions = useQuery({
    queryKey: ["professor-session-completion", user?.id, studentId, today],
    enabled: !!user,
    queryFn: async ({ signal }) => {
      const since = new Date(`${today}T12:00:00`);
      since.setDate(since.getDate() - 29);
      const sinceDate = since.toISOString().slice(0, 10);
      const [prescribed, executions] = await Promise.all([
        supabase.from("daily_workouts")
          .select("id,workout_date,day_name,workout_type")
          .eq("athlete_id", studentId)
          .gte("workout_date", sinceDate).lte("workout_date", today)
          .order("workout_date", { ascending: false }).limit(30).abortSignal(signal),
        (supabase as any).from("workout_executions")
          .select("daily_workout_id,workout_date,status,completion_valid,professor_confirmed_at")
          .eq("athlete_id", studentId)
          .gte("workout_date", sinceDate).lte("workout_date", today)
          .abortSignal(signal),
      ]);
      if (prescribed.error) throw prescribed.error;
      // Sem a migration aplicada, a coluna nova pode não existir: lê sem ela
      // em vez de fingir que não há sessões.
      if (executions.error) {
        const retry = await (supabase as any).from("workout_executions")
          .select("daily_workout_id,workout_date,status,completion_valid")
          .eq("athlete_id", studentId)
          .gte("workout_date", sinceDate).lte("workout_date", today)
          .abortSignal(signal);
        if (retry.error) throw retry.error;
        return { prescribed: prescribed.data ?? [], executions: retry.data ?? [] };
      }
      return { prescribed: prescribed.data ?? [], executions: executions.data ?? [] };
    },
  });

  async function mark(sessionId: string, date: string) {
    if (busyId) return;
    if (!window.confirm(`Marcar a sessão de ${date.split("-").reverse().join("/")} de ${studentName} como concluída? Isso registra sua confirmação como professor, sem enviar mensagem ao aluno.`)) return;
    setBusyId(sessionId);
    try {
      const { data, error } = await supabase.rpc("fn_professor_mark_session_completed" as never, {
        p_daily_workout_id: sessionId,
      } as never);
      if (error) throw error;
      const result = data as { saved?: boolean; already_completed?: boolean } | null;
      if (!result?.saved) throw new Error("Conclusão não confirmada pelo servidor.");
      toast.success(result.already_completed ? "Esta sessão já estava concluída." : "Sessão marcada como concluída.");
      await sessions.refetch();
      void qc.invalidateQueries({ queryKey: ["coach-student-context"] });
      void qc.invalidateQueries({ queryKey: ["coach-overview"] });
      void qc.invalidateQueries({ queryKey: ["professor-week"] });
      window.dispatchEvent(new Event("9fit:workout-updated"));
    } catch (error) {
      const message = (error as { message?: string })?.message ?? "";
      toast.error(/fn_professor_mark_session_completed|schema cache|does not exist/i.test(message)
        ? "Marcação ainda não ativada no servidor (migration pendente). Nada foi alterado."
        : `Não foi possível marcar: ${message || "tente novamente."}`);
    } finally {
      setBusyId(null);
    }
  }

  const rows = (sessions.data?.prescribed ?? []).map(session => ({
    session,
    state: sessionState(session, sessions.data?.executions ?? [], today),
  })).filter(row => row.state !== "descanso" && (!focusDate || row.session.workout_date === focusDate));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sessões prescritas — conclusão</CardTitle>
        <p className="text-sm text-muted-foreground">
          Últimos 30 dias. Sessão presencial que não voltou pelo Train pode ser
          confirmada aqui pelo professor, com proveniência registrada.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {sessions.isPending ? <p role="status">Carregando sessões…</p>
          : sessions.isError ? (
            <p role="alert" className="text-sm text-destructive">
              Não foi possível confirmar as sessões deste aluno.{" "}
              <button className="underline" onClick={() => void sessions.refetch()}>Tentar novamente</button>
            </p>
          ) : !rows.length ? <p className="text-sm text-muted-foreground">{focusDate ? "Nenhuma sessão prescrita para esta data. O compromisso foi registrado, sem criar uma execução de treino." : "Nenhuma sessão prescrita nos últimos 30 dias."}</p>
          : rows.map(({ session, state }) => (
            <div key={session.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
              <div className="min-w-0">
                <p className="font-medium">{session.workout_date.split("-").reverse().join("/")} · {session.day_name || "Treino"}</p>
                <p className="text-sm text-muted-foreground">{LABEL[state]}</p>
              </div>
              {canMarkCompleted(state) && (
                <Button size="sm" disabled={busyId !== null} onClick={() => void mark(session.id, session.workout_date)}>
                  {busyId === session.id ? "Marcando…" : "Marcar concluída"}
                </Button>
              )}
            </div>
          ))}
      </CardContent>
    </Card>
  );
}
