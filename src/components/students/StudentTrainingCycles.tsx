import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { businessDate } from "@/services/dailyContextRules";
import { PERIODIZER_STALE, confirmedRead } from "@/lib/periodizerRead";
import { withTimeout } from "@/lib/withTimeout";
import { deriveCurrentCycle } from "@/lib/currentCycle";
export function StudentTrainingCycles({
  athleteId,
  professional = false,
  onHasCycles,
}: {
  athleteId: string;
  professional?: boolean;
  onHasCycles?: (has: boolean) => void;
}) {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ["student-training-cycles", user?.id, athleteId],
    refetchInterval: 30000,
    queryFn: async () => {
      // Sem timeout, uma resposta perdida deixava "Carregando ciclos…" para
      // sempre (4.4). Com timeout, cai no estado "leitura não confirmada".
      const { data, error } = await withTimeout<{ data: any[] | null; error: Error | null }>((supabase as any)
        .from("student_training_cycles")
        .select("id,title,start_date,end_date,weeks,created_at")
        .eq("athlete_id", athleteId)
        .order("start_date", { ascending: false })
        .limit(12));
      if (error) throw error;
      return data as any[];
    },
  });
  // Mesma fonte do PlanejamentoPro/relógio do plano: sem ciclo nativo
  // publicado, o ciclo atual é derivado da periodização ativa e rotulado
  // como derivado (4.4) — nunca inventado.
  const activeQ = useQuery({
    queryKey: ["active-periodization-cycle", user?.id, athleteId],
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await withTimeout<{ data: any; error: Error | null }>((supabase as any)
        .from("vw_athlete_periodizacao_ativa")
        .select("plan_name,current_phase,current_week_index,macrocycle,macro_weeks")
        .eq("athlete_id", athleteId)
        .maybeSingle());
      if (error) throw error;
      return data ?? null;
    },
  });
  const view = confirmedRead(q.data, q.isPending, q.isError);
  const currentCycle = deriveCurrentCycle({
    publishedCycles: q.data ?? [],
    activePeriodization: activeQ.data ?? null,
    today: businessDate(),
  });
  useEffect(() => {
    if (q.data) onHasCycles?.(q.data.some((c) => c.end_date >= businessDate()) || currentCycle.kind === "derived");
    // currentCycle.kind muda só quando a fonte muda; onHasCycles é estável no pai via useCallback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data, onHasCycles, currentCycle.kind]);
  return (
    <section className="rounded-xl border bg-card p-4 space-y-3">
      <h2 className="font-semibold">Ciclos publicados pelo profissional</h2>
      {view.state === "loading" ? (
        <p>Carregando ciclos…</p>
      ) : view.state === "unread" ? (
        <p role="alert">
          Leitura dos ciclos não confirmada. Isso não significa que não há ciclo publicado.{" "}
          <button className="underline" onClick={() => void q.refetch()}>
            Tentar novamente
          </button>
        </p>
      ) : (
        <>
          {view.state === "stale" && (
            <p role="alert">
              {PERIODIZER_STALE}{" "}
              <button className="underline" onClick={() => void q.refetch()}>
                Tentar novamente
              </button>
            </p>
          )}
          {!view.value.length ? (
            <div className="space-y-2">
              {currentCycle.kind === "derived" ? (
                <article className="rounded-lg border p-3">
                  <h3 className="font-semibold">
                    Ciclo atual{currentCycle.planName ? ` · ${currentCycle.planName}` : ""}
                  </h3>
                  <p className="text-sm">{currentCycle.label}</p>
                  <p className="text-sm text-muted-foreground">
                    Derivado da sua periodização ativa. Nenhum ciclo nativo foi
                    publicado ainda; quando o profissional publicar um, ele
                    aparece aqui com vigência e sessões.
                  </p>
                </article>
              ) : activeQ.isPending ? (
                <p className="text-sm text-muted-foreground" role="status">
                  Verificando sua periodização ativa…
                </p>
              ) : activeQ.isError ? (
                <p className="text-sm text-muted-foreground" role="alert">
                  Nenhum ciclo nativo publicado ainda, e a leitura da
                  periodização ativa não foi confirmada — isso não significa
                  que ela não exista.{" "}
                  <button className="underline" onClick={() => void activeQ.refetch()}>
                    Tentar novamente
                  </button>
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nenhum ciclo publicado e nenhuma periodização ativa
                  localizada. Seu treino e seu protocolo continuam
                  disponíveis; o próximo passo é o profissional publicar o
                  ciclo ou ativar sua periodização.
                </p>
              )}
              <div className="flex flex-wrap gap-4">
                <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline" to="/9fit/train">Ir para o treino de hoje</Link>
                <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline" to="/9fit/protocolo">Ver meu protocolo</Link>
                <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline" to="/9fit/staff">Falar com um profissional</Link>
              </div>
            </div>
          ) : (
            view.value.map((c) => (
          <article key={c.id} className="rounded-lg border p-3">
            <h3 className="font-semibold">{c.title}</h3>
            <p className="text-sm">
              {new Date(`${c.start_date}T12:00:00`).toLocaleDateString('pt-BR')} a {new Date(`${c.end_date}T12:00:00`).toLocaleDateString('pt-BR')} · {c.weeks} semanas ·{" "}
              {businessDate() < c.start_date
                ? "Programado"
                : businessDate() > c.end_date
                  ? "Período encerrado"
                  : "Vigente"}
            </p>
            {!professional && (
              <Link
                className="text-sm text-primary underline"
                to={`/9fit/train?tab=semana&date=${businessDate() < c.start_date ? c.start_date : businessDate() > c.end_date ? c.end_date : businessDate()}`}
              >
                Conferir sessões
              </Link>
            )}
          </article>
            ))
          )}
        </>
      )}
    </section>
  );
}

