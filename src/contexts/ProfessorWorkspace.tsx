import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { withTimeout } from "@/lib/withTimeout";
import { groupStudentDuplicates } from "@/lib/studentDuplicates";
import {
  ATHLETE_PARAM,
  isAthleteId,
  withAthlete,
} from "@/lib/professorWorkspace";
export interface CoachStudent {
  id: string;
  name: string;
  user_id: string | null;
  goal: string | null;
  active: boolean;
}
interface Workspace {
  students: CoachStudent[];
  selected: CoachStudent | null;
  athleteId: string | null;
  loading: boolean;
  total: number;
  search: string;
  searchStudents: (term: string) => void;
  error: boolean;
  select: (id: string | null) => void;
  retry: () => void;
  link: (path: string) => string;
}
const Context = createContext<Workspace | null>(null);
const EMPTY_STUDENTS: CoachStudent[] = [];
export function ProfessorWorkspaceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth(),
    location = useLocation(),
    navigate = useNavigate();
  const key = `9fit:professor:student:${user?.id || "none"}`;
  const [remembered, setRemembered] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  });
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => { const timer=setTimeout(()=>setDebouncedSearch(search),300);return ()=>clearTimeout(timer); },[search]);
  useEffect(() => {
    try {
      setRemembered(sessionStorage.getItem(key));
    } catch {
      setRemembered(null);
    }
  }, [key]);
  const params = new URLSearchParams(location.search), explicit = params.get(ATHLETE_PARAM);
  const candidate = explicit === null ? remembered : explicit;
  const query = useQuery({
    queryKey: ["professor-students", user?.id, debouncedSearch, candidate],
    enabled: !!user,
    staleTime: 300_000,
    queryFn: async ({ signal }) => {
      const { data, error } = await withTimeout(supabase.rpc("fn_coach_students_page" as any, {p_offset:0,p_limit:100,p_search:debouncedSearch,p_selected_id:isAthleteId(candidate)?candidate:null} as any).abortSignal(signal));
      if (error) throw error;
      const value=data as unknown as {students:CoachStudent[];selected:CoachStudent|null;total:number};
      if (!Array.isArray(value?.students) || !Number.isSafeInteger(value.total)) throw new Error("Lista de alunos inválida");
      if(value.selected && value.selected.id!==candidate)throw new Error("Seleção de aluno inválida");
      return value;
    },
  });
  const selected = query.isError
    ? null
    : (query.data?.selected ?? null);
  const athleteId = selected?.id ?? null;
  const select = (id: string | null) => {
    // The server resolves the selection, including students outside this page.
    if (id && !isAthleteId(id)) return;
    setRemembered(id);
    try {
      if (id) sessionStorage.setItem(key, id);
      else sessionStorage.removeItem(key);
    } catch {
      /* Optional navigation memory. */
    }
    const next = new URLSearchParams(location.search);
    if (id) next.set(ATHLETE_PARAM, id);
    else next.set(ATHLETE_PARAM, "");
    navigate({ pathname: location.pathname, search: next.toString() });
  };
  useEffect(() => {
    if (selected) {
      setRemembered(selected.id);
      try {
        sessionStorage.setItem(key, selected.id);
      } catch {}
    }
  }, [selected?.id, key]);
  return (
    <Context.Provider
      value={{
        students: [...new Map((query.data?.students ?? EMPTY_STUDENTS).filter((s) => s && s.id).map((s) => [s.id, s])).values()],
        selected,
        athleteId,
        loading: query.isLoading || search!==debouncedSearch,
        total: query.data?.total ?? 0,
        search,
        searchStudents:setSearch,
        error: query.isError || !!(explicit && !query.isLoading && !selected),
        select,
        retry: () => {
          void query.refetch();
        },
        link: (path) => withAthlete(path, athleteId),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useProfessorWorkspace() {
  const context = useContext(Context);
  if (!context) throw new Error("ProfessorWorkspaceProvider ausente");
  return context;
}
export function ProfessorStudentBar() {
  const w = useProfessorWorkspace();
  const search=w.search, setSearch=w.searchStudents;
  const matches = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    const unique = [...new Map(w.students.filter((s) => s && s.id).map((s) => [s.id, s])).values()];
    return term ? unique.filter(student => (student.name || '').toLocaleLowerCase('pt-BR').includes(term)) : unique;
  }, [search, w.students]);
  const options = matches.slice(0, 100);
  if (w.selected && !options.some(student => student.id === w.selected?.id)) options.unshift(w.selected);
  // Busca sem repetir a pessoa: duplicados viram um grupo com os cadastros
  // dentro, cada um selecionável pelo código. Nada é apagado/mesclado.
  const optionGroups = groupStudentDuplicates(
    options.map((student) => ({ ...student, userId: student.user_id })),
  );
  return (
    <section
      className="nine-core-context border bg-card p-3"
      aria-label="Contexto do aluno"
    >
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="professor-student" className="text-sm font-medium">
          Contexto do acompanhamento
        </label>
        <input
          aria-label="Buscar aluno em acompanhamento"
          placeholder="Buscar aluno pelo nome"
          type="search"
          value={search}
          onChange={event => setSearch(event.target.value)}
          className="min-h-11 max-w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
        />
        <select
          id="professor-student"
          className="min-h-11 max-w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
          value={w.athleteId ?? ""}
          disabled={w.loading || w.error}
          onChange={(e) => w.select(e.target.value || null)}
        >
          <option value="">Visão geral da carteira</option>
          {optionGroups.map((group) =>
            group.isDuplicate ? (
              <optgroup key={group.key} label={`${group.label} — ${group.members.length} cadastros agrupados (conferir)`}>
                {group.members.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name || "Aluno sem nome"} · cadastro {s.id.slice(0, 8)}{!s.active ? " · bloqueado" : ""}
                  </option>
                ))}
              </optgroup>
            ) : (
              <option key={group.members[0].id} value={group.members[0].id}>
                {group.members[0].name || "Aluno sem nome"}{!group.members[0].active ? " · bloqueado" : ""}
              </option>
            ),
          )}
        </select>
        {w.total > 100 && <span className="text-xs text-muted-foreground">Mostrando até 100 de {w.total} cadastros nesta busca. Digite o nome para encontrar outro aluno.</span>}
        {search && matches.length === 0 && <span role="status" className="text-xs text-muted-foreground">Nenhum aluno com esse nome.</span>}
        {w.loading && <span className="text-xs">Carregando vínculo…</span>}
        {w.error && (
          <div role="alert" className="text-sm text-destructive">
            Não foi possível confirmar o aluno.{" "}
            <button onClick={w.retry} className="underline">
              Tentar novamente
            </button>{" "}
            <button onClick={() => w.select(null)} className="underline">
              Limpar seleção
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export function ProfessorScope({ children }: { children: React.ReactNode }) {
  const w = useProfessorWorkspace();
  return <div key={w.athleteId ?? "all"}>{children}</div>;
}
