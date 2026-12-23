import { useCallback, useEffect, useState } from "react";
import { CalendarRange, Compass, HeartHandshake, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { businessDate } from "@/services/dailyContextRules";
import { withTimeout } from "@/lib/withTimeout";
import {
  MARCO_SESSOES_REFERENCIA,
  periodizacaoUso,
  type PeriodizacaoUso,
} from "@/lib/periodizacaoUso";

/**
 * Jornada — periodização de uso no app (6.2 macro · 6.3 meso · 6.4 micro/
 * intradiário · 6.5 resgate). Desenho aprovado pelo Roni em 23/dez.
 *
 * Leitura de treinos: mesmo filtro da fonte única (`status=completed` +
 * `completion_valid`, services/activitySummary, PR #161) — aqui só lemos as
 * datas para montar as janelas; nenhuma contagem paralela com outro filtro.
 * Sem push real e sem janela comercial anual (6.6 é decisão do Roni).
 */

type LoadState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: PeriodizacaoUso };

const STATUS_LABEL: Record<string, string> = {
  atingido: "marco atingido",
  "em-andamento": "em andamento",
  pendente: "marco pendente — foco se repete com ajuste",
  futuro: "a caminho",
};

export function JornadaPeriodizacao({ athleteId }: { athleteId: string }) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const [sessions, checkins] = await withTimeout(
        Promise.all([
          supabase
            .from("workout_executions")
            .select("workout_date")
            .eq("athlete_id", athleteId)
            .eq("status", "completed")
            .eq("completion_valid", true)
            .order("workout_date", { ascending: true })
            .limit(1000),
          supabase
            .from("daily_checkins")
            .select("checkin_date")
            .eq("athlete_id", athleteId)
            .order("checkin_date", { ascending: false })
            .limit(60),
        ]),
      );
      if (sessions.error) throw sessions.error;
      if (checkins.error) throw checkins.error;
      setState({
        kind: "ready",
        data: periodizacaoUso({
          today: businessDate(),
          sessionDays: (sessions.data ?? []).map((row) => row.workout_date),
          checkinDays: (checkins.data ?? []).map((row) => row.checkin_date),
        }),
      });
    } catch (error) {
      setState({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Não foi possível ler sua jornada agora.",
      });
    }
  }, [athleteId]);

  useEffect(() => {
    void load();
    const refresh = () => void load();
    window.addEventListener("9fit:workout-updated", refresh);
    window.addEventListener("9fit:sync_updated", refresh);
    return () => {
      window.removeEventListener("9fit:workout-updated", refresh);
      window.removeEventListener("9fit:sync_updated", refresh);
    };
  }, [load]);

  if (state.kind === "loading") {
    return (
      <section className="mb-4 rounded-2xl border border-border bg-card p-4" role="status">
        <p className="text-sm text-muted-foreground">Lendo sua jornada…</p>
      </section>
    );
  }

  if (state.kind === "error") {
    return (
      <section className="mb-4 rounded-2xl border border-destructive/40 bg-destructive/10 p-4" role="alert">
        <p className="text-sm font-semibold text-foreground">Jornada não lida</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {state.message} Nenhum marco foi inventado sem a leitura confirmar.
        </p>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary underline"
        >
          <RefreshCw className="h-4 w-4" strokeWidth={1.75} /> Tentar de novo
        </button>
      </section>
    );
  }

  const { data } = state;
  const current = data.current;

  return (
    <section className="mb-4 rounded-2xl border border-border bg-card p-4" aria-label="Jornada de 12 meses">
      <header className="flex items-start gap-3">
        <Compass className="mt-0.5 h-5 w-5 shrink-0 text-primary" strokeWidth={1.75} />
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Jornada · 12 meses
          </p>
          {current ? (
            <>
              <h2 className="text-base font-semibold text-foreground">
                Trimestre {current.quarter} — {current.quarterName}
              </h2>
              <p className="text-sm text-muted-foreground">
                Mês {current.month} · {current.name}: {current.focus}. Dia {data.journeyDay} da
                jornada, {data.report.totalSessions}{" "}
                {data.report.totalSessions === 1 ? "sessão registrada" : "sessões registradas"} no
                histórico.
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Marco do mês: {current.marco} · {STATUS_LABEL[current.status]} (
                {current.sessions}/{MARCO_SESSOES_REFERENCIA} sessões registradas na janela do mês)
              </p>
              {data.repeatFocus && (
                <p className="mt-1 text-xs text-primary">
                  O mês {data.repeatFocus.month} ({data.repeatFocus.name}) fechou sem a prova
                  completa: o foco dele se repete com ajuste, sem fingir avanço.
                </p>
              )}
            </>
          ) : (
            <>
              <h2 className="text-base font-semibold text-foreground">Fundação e prova</h2>
              <p className="text-sm text-muted-foreground">
                A jornada começa no primeiro treino registrado — esse é o dia 1. Sem registro,
                nenhum marco é inventado.
              </p>
            </>
          )}
        </div>
      </header>

      <ol className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Meses da jornada">
        {data.months.map((month) => (
          <li
            key={month.month}
            className={
              month.month === current?.month
                ? "rounded-xl border border-primary/50 bg-primary/10 p-2"
                : "rounded-xl border border-border p-2"
            }
          >
            <p className="text-[11px] font-semibold text-muted-foreground">
              Mês {month.month} · T{month.quarter}
            </p>
            <p className="text-xs font-semibold text-foreground">{month.name}</p>
            <p className="text-[11px] text-muted-foreground">{STATUS_LABEL[month.status]}</p>
          </li>
        ))}
      </ol>

      {data.meso && (
        <div className="mt-4 rounded-xl border border-border p-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <CalendarRange className="h-4 w-4 text-primary" strokeWidth={1.75} />
            Mês atual · semana {data.meso.week} — {data.meso.name}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {data.meso.training}. {data.meso.system}. {data.meso.closing}.
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Base → carga → pico → ajuste:{" "}
            {data.mesoSessions.slice(0, 4).map((count, index) => (
              <span key={index}>
                {index > 0 ? " · " : ""}semana {index + 1}: {count}{" "}
                {count === 1 ? "sessão" : "sessões"}
              </span>
            ))}
            .
          </p>
          {data.report.isReportWeek && (
            <p className="mt-2 text-xs text-foreground">
              Relatório do mês: {data.report.sessionsThisCalendarMonth} sessões neste mês de
              calendário · {data.report.sessionsLast30Days} nos últimos 30 dias ·{" "}
              {data.report.sessionsThisWeek} nesta semana. Próximo bloco se desenha no fechamento
              de domingo.
            </p>
          )}
        </div>
      )}

      <div className="mt-4 rounded-xl border border-border p-3">
        <p className="text-sm font-semibold text-foreground">
          Hoje{data.micro ? ` · ${data.micro.label} — ${data.micro.type}` : ""}
        </p>
        {data.micro && (
          <p className="mt-1 text-xs text-muted-foreground">
            {data.micro.action}. Registro do dia: {data.micro.record}.
          </p>
        )}
        <ol className="mt-2 flex flex-wrap gap-1.5" aria-label="Semana atual">
          {data.weekDays.map((day) => (
            <li
              key={day.day}
              className={
                day.isToday
                  ? "rounded-full border border-primary/50 bg-primary/10 px-2 py-1 text-[11px] font-semibold text-foreground"
                  : "rounded-full border border-border px-2 py-1 text-[11px] text-muted-foreground"
              }
            >
              {day.label.slice(0, 3)} · {day.type}
              {day.done ? " · feito" : ""}
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-muted-foreground">
          {data.intra.map((step) => `${step.moment}: ${step.what}`).join(" → ")}
        </p>
        <p className="mt-2 text-sm font-semibold text-primary">Próximo passo: {data.nextStep}</p>
      </div>

      {data.rescue.level > 0 && (
        <div className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-3" role="status">
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <HeartHandshake className="h-4 w-4 text-primary" strokeWidth={1.75} />
            {data.rescue.title}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{data.rescue.message}</p>
        </div>
      )}
    </section>
  );
}
