import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useProfessorWorkspace } from "@/contexts/ProfessorWorkspace";
import { ProfessionalMessages } from "@/components/students/ProfessionalMessages";
import { Button } from "@/components/ui/button";

export default function ProfessorMessagesPage() {
  const w = useProfessorWorkspace();
  const [search, setSearch] = useState("");
  const students = useMemo(() => {
    const unique = [...new Map(w.students.filter((s) => s && s.id).map((s) => [s.id, s])).values()];
    const term = search.trim().toLocaleLowerCase("pt-BR");
    return term ? unique.filter((s) => (s.name || "").toLocaleLowerCase("pt-BR").includes(term)) : unique;
  }, [w.students, search]);

  return (
    <div className="space-y-4">
      <header>
        <p className="nine-core-kicker">Conversas</p>
        <h1 className="nine-core-title">Mensagens</h1>
        <p className="text-sm text-muted-foreground">
          Escolha um aluno para abrir a conversa. A mensagem vai para o 9Zap dele; nada é enviado sem você escrever e tocar em enviar.
        </p>
      </header>
      <div className="grid gap-4 lg:grid-cols-[minmax(240px,340px)_1fr]">
        <section className="space-y-3 rounded-xl border bg-card p-4" aria-label="Conversas por aluno">
          <label className="block text-sm">
            Buscar conversa
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nome do aluno"
              className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2"
            />
          </label>
          {w.loading ? (
            <p role="status" className="text-sm">Carregando alunos…</p>
          ) : w.error ? (
            <div role="alert" className="space-y-2 text-sm">
              <p>Não foi possível carregar a carteira para listar as conversas.</p>
              <Button variant="outline" onClick={w.retry}>Tentar novamente</Button>
            </div>
          ) : !students.length ? (
            <div className="space-y-2 text-sm">
              <p>{search ? "Nenhum aluno com esse nome." : "Nenhum aluno na carteira ainda."}</p>
              {!search && <Button asChild variant="outline"><Link to="/app/alunos">Abrir carteira de alunos</Link></Button>}
            </div>
          ) : (
            <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto">
              {students.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => w.select(s.id)}
                    aria-current={w.athleteId === s.id ? "true" : undefined}
                    className={`flex min-h-11 w-full items-center justify-between gap-2 px-2 py-2 text-left text-sm hover:bg-muted ${w.athleteId === s.id ? "bg-muted font-semibold" : ""}`}
                  >
                    <span>
                      {s.name || "Aluno sem nome"}
                      {students.filter((o) => o.name === s.name).length > 1 ? <span className="text-xs text-muted-foreground"> · cadastro {s.id.slice(0, 8)}</span> : null}
                    </span>
                    <span className="text-xs text-muted-foreground">{s.active ? "Ativo" : "Bloqueado"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {w.total > students.length && !search && (
            <p className="text-xs text-muted-foreground">Mostrando {students.length} de {w.total} cadastros. Busque pelo nome para encontrar outro.</p>
          )}
        </section>
        {w.selected ? (
          <ProfessionalMessages key={w.selected.id} athleteId={w.selected.id} name={w.selected.name} professional />
        ) : (
          <section className="space-y-2 rounded-xl border bg-card p-5" aria-label="Nenhuma conversa aberta">
            <h2 className="font-semibold">Nenhuma conversa aberta</h2>
            <p className="text-sm text-muted-foreground">Selecione um aluno na lista ao lado para ver o histórico e escrever. Sem seleção, nenhuma mensagem é criada.</p>
          </section>
        )}
      </div>
    </div>
  );
}
