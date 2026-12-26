import { withTimeout } from "@/lib/withTimeout";
import { CoreWorkdayView } from "./CoreWorkdayView";
import type { ReactNode } from "react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useProfessorWorkspace } from "@/contexts/ProfessorWorkspace";
import { businessDate } from "@/services/dailyContextRules";
import { previousDate } from "@/lib/studentDates";
import {
  summarizeOverview,
  type CoachOverviewRow,
} from "@/lib/professorOverview";
import { exportToCSV } from "@/utils/exportUtils";
import { Button } from "@/components/ui/button";
import { goalLabel } from "@/lib/athleteGoal";
import {
  countStudents,
  duplicateBasisLabel,
  groupStudentDuplicates,
} from "@/lib/studentDuplicates";
export function CoachOverview({
  title = "Visão geral",
  report = false,
  dashboard = false,
  children,
}: {
  title?: string;
  report?: boolean;
  dashboard?: boolean;
  children?: ReactNode;
}) {
  const { user } = useAuth(),
    w = useProfessorWorkspace();
  const [period, setPeriod] = useState(30);
  const [includeTraining, setIncludeTraining] = useState(true);
  const [includeProfile, setIncludeProfile] = useState(true);
  const end = businessDate();
  let start = end;
  for (let i = 1; i < period; i++) start = previousDate(start);
  const q = useQuery({
    queryKey: ["coach-overview", user?.id, start, end],
    enabled: !!user,
    refetchInterval: 30000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc("fn_coach_overview" as any, {
        p_start: start,
        p_end: end,
      }));
      if (error) throw error;
      if (!data || typeof data !== "object" || !Array.isArray((data as { students?: unknown }).students)) throw new Error("Indicadores indisponíveis");
      return data as unknown as {
        start: string;
        end: string;
        generated_at: string;
        students: CoachOverviewRow[];
      };
    },
  });
  if (dashboard)
    return (
      <CoreWorkdayView
        rows={
          Array.isArray(q.data?.students)
            ? w.athleteId
              ? q.data.students.filter((row) => row.id === w.athleteId)
              : q.data.students
            : undefined
        }
        loading={q.isPending}
        error={q.isError || (!q.isPending && !Array.isArray(q.data?.students))}
        period={period}
        start={start}
        end={end}
        generatedAt={q.data?.generated_at}
        scopeName={w.selected?.name}
        link={w.link}
        onPeriodChange={setPeriod}
        onRefresh={() => void q.refetch()}
      >
        {children}
      </CoreWorkdayView>
    );
  if (q.isLoading) return <p>Carregando indicadores confirmados…</p>;
  if (q.isError || !q.data)
    return (
      <div role="alert">
        Não foi possível carregar os indicadores. Nenhum zero foi calculado a
        partir de falha.{" "}
        <Button variant="outline" onClick={() => void q.refetch()}>
          Tentar novamente
        </Button>
      </div>
    );
  const rows = w.athleteId
      ? q.data.students.filter((r) => r.id === w.athleteId)
      : q.data.students,
    summary = summarizeOverview(rows, end);
  // Contagem única: o denominador é cadastro. Nome repetido é agrupado e
  // relatado (pode ser duplicado ou homônimo); nada é apagado/mesclado.
  const studentCounts = countStudents(rows);
  const duplicateGroups = groupStudentDuplicates(rows).filter((g) => g.isDuplicate);
  const duplicatedIds = new Set(duplicateGroups.flatMap((g) => g.members.map((m) => m.id)));
  const exportRows = report
    ? rows.map((row) => ({
        Aluno: row.name,
        ...(includeProfile
          ? { Objetivo: goalLabel(row.goal), Ativo: row.active ? "Sim" : "Não" }
          : {}),
        Inicio: start,
        Fim: end,
        ...(includeTraining
          ? {
              Treinos_concluidos: row.completed_workouts,
              Sessoes_prescritas: row.prescribed_sessions,
              RPE_medio: row.avg_rpe ?? "Não informado",
              Minutos_registrados: row.duration_minutes,
            }
          : {}),
      }))
    : [];
  const exportColumns = exportRows.length ? Object.keys(exportRows[0]) : [];

  function download() {
    exportToCSV(exportRows, `acompanhamento-${start}-${end}`);
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="nine-core-title text-2xl font-bold">{title}</h1>
          <p className="text-sm text-muted-foreground">
            {w.selected ? w.selected.name : "Alunos autorizados"} · {start.split("-").reverse().join("/")} a{" "}
            {end.split("-").reverse().join("/")} · calendário de São Paulo.
          </p>
        </div>
        <div className="flex gap-2">
          <select
            aria-label="Período dos indicadores"
            value={period}
            onChange={(e) => setPeriod(Number(e.target.value))}
            className="rounded-lg border bg-background p-2"
          >
            <option value={7}>7 dias</option>
            <option value={30}>30 dias</option>
            <option value={90}>90 dias</option>
          </select>
          <Button variant="outline" onClick={() => void q.refetch()}>
            Atualizar
          </Button>
          {report && (
            <Button disabled={!rows.length} onClick={download}>
              Exportar CSV
            </Button>
          )}
        </div>
      </div>
      {!report && (
        <div className="nine-core-overview">
          <div>
            <p className="nine-core-kicker">Carteira de alunos</p>
            <p
              key={summary.active}
              className="nine-core-metric nine-core-metric-change"
            >
              {summary.active}
            </p>
            <p className="text-sm text-muted-foreground">Cadastros ativos</p>
          </div>
          <div>
            <p className="nine-core-kicker">Treinos no período</p>
            <p
              key={summary.completed}
              className="nine-core-metric nine-core-metric-change"
            >
              {summary.completed}
            </p>
            <p className="text-sm text-muted-foreground">
              Execuções concluídas
            </p>
          </div>
          <div>
            <p className="nine-core-kicker">Prescrição</p>
            <p
              key={summary.withoutTraining}
              className="nine-core-metric nine-core-metric-change"
            >
              {summary.withoutTraining}
            </p>
            <p className="text-sm text-muted-foreground">
              Alunos sem atribuição de treino
            </p>
          </div>
        </div>
      )}
      <div className="nine-core-overview-secondary">
        {[
          ["Cadastros no total", summary.students],
          ["Cadastros ativos", summary.active],
          ["Cadastros bloqueados", summary.blocked],
          ["Execuções concluídas", summary.completed],
          ["Sessões prescritas no período", summary.prescribed],
          ["Sem atribuição de treino", summary.withoutTraining],
          ["Atribuição sem vencimento", summary.withoutEndDate],
          ["Atribuição vencida", summary.expired],
        ]
          .filter(
            ([label]) =>
              report ||
              ![
                "Cadastros ativos",
                "Execuções concluídas",
                "Sem atribuição de treino",
              ].includes(String(label))
          )
          .map(([label, value]) => (
            <div
              key={String(label)}
              className="nine-core-overview-secondary-item"
            >
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="mt-2 text-2xl font-bold">{value}</p>
            </div>
          ))}
      </div>
      <p className="text-sm text-muted-foreground">
        {summary.active} ativos + {summary.blocked} bloqueados = {summary.students} cadastros
        {studentCounts.extras > 0 && (
          <> · {studentCounts.pessoasProvaveis} nomes distintos — {studentCounts.extras} {studentCounts.extras === 1 ? "cadastro" : "cadastros"} com nome repetido, agrupados no relatório abaixo (duplicado ou homônimo; nenhum apagado)</>
        )}
        .
      </p>
      {duplicateGroups.length > 0 && (
        <details className="rounded-md border border-amber-500/50 bg-card px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium">
            Relatório de nomes repetidos na carteira: {duplicateGroups.length} {duplicateGroups.length === 1 ? "grupo" : "grupos"}, {studentCounts.cadastrosEmDuplicidade} cadastros — conferir; nada foi apagado ou mesclado
          </summary>
          <ul className="mt-3 space-y-2 text-sm">
            {duplicateGroups.map((group) => (
              <li key={group.key}>
                <strong>{group.label}</strong> — {group.members.length} cadastros ({duplicateBasisLabel[group.basis]}):{" "}
                {group.members.map((member) => `código ${member.id.slice(0, 8)} (${member.active ? "ativo" : "bloqueado"})`).join(" · ")}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            Esta leitura não traz e-mail/conta, então o agrupamento é só pelo nome. Confira cada cadastro em Alunos antes de decidir qualquer mesclagem.
          </p>
        </details>
      )}
      <p className="text-xs text-muted-foreground">
        Execuções vêm dos registros concluídos no Train; prescrição não comprova
        execução. Atribuições são classificadas por pessoa, com vigência na data
        atual. RPE é esforço percebido e não SYNC ou avaliação clínica.
      </p>
      {report && (
        <div className="border-t pt-4">
          <h2 className="text-lg font-semibold">Prévia dos registros</h2>
          <p className="text-sm text-muted-foreground">
            {rows.length}{" "}
            {rows.length === 1 ? "cadastro no arquivo" : "cadastros no arquivo"} ·{" "}
            {period} dias · CSV
          </p>
        </div>
      )}
      {report && (
        <details className="rounded-md border bg-card px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium">
            Seções do CSV
          </summary>
          <fieldset className="mt-3 flex flex-wrap gap-4 text-sm">
            <legend className="sr-only">Seções opcionais do relatório</legend>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeProfile}
                onChange={(event) => setIncludeProfile(event.target.checked)}
              />
              Perfil do aluno
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeTraining}
                onChange={(event) => setIncludeTraining(event.target.checked)}
              />
              Indicadores de treino
            </label>
          </fieldset>
        </details>
      )}
      {report && exportRows.length > 0 && (
        <div
          className="overflow-auto rounded-md border"
          tabIndex={0}
          role="region"
          aria-label="Prévia do CSV"
        >
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/40">
              <tr>
                {exportColumns.map((column) => (
                  <th
                    key={column}
                    scope="col"
                    className="whitespace-nowrap p-3"
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {exportRows.map((row, index) => (
                <tr key={rows[index].id} className="border-t">
                  {Object.entries(row).map(([column, value]) => (
                    <td key={column} className="whitespace-nowrap p-3">
                      {value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {report && exportRows.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Nenhum aluno neste escopo.
        </p>
      )}
      {!report && (
        <div className="overflow-auto rounded-md border">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b bg-muted/40">
                {[
                  "Aluno",
                  "Concluídos",
                  "Prescritos",
                  "RPE médio",
                  "Minutos",
                ].map((h) => (
                  <th key={h} className="p-3">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b">
                  <td className="p-3">
                    <Link
                      to={`/app/acompanhamento?athlete=${r.id}`}
                      data-nine-core-transition="student"
                      className="text-primary underline"
                    >
                      {r.name || "Aluno sem nome"}{duplicatedIds.has(r.id) ? ` · cadastro ${r.id.slice(0, 8)} · nome repetido` : ""}
                    </Link>
                  </td>
                  <td className="p-3">{r.completed_workouts}</td>
                  <td className="p-3">{r.prescribed_sessions}</td>
                  <td className="p-3">{r.avg_rpe ?? "Não informado"}</td>
                  <td className="p-3">{r.duration_minutes}</td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={5} className="p-5">
                    Nenhum aluno neste escopo.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap gap-3 text-sm">
        {[
          ["Acompanhamento", "/app/acompanhamento"],
          ["Revisar treino", "/app/treino-ia"],
          ["Agenda", "/app/agenda"],
          ["Conversas", "/app/mensagens"],
        ].map(([label, path]) => (
          <Link
            key={path}
            to={w.link(path)}
            className="rounded-lg border px-3 py-2"
          >
            {label}
          </Link>
        ))}
      </div>
    </section>
  );
}
