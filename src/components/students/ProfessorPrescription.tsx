import { isAthleteId } from "@/lib/professorWorkspace";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useProfessorWorkspace } from "@/contexts/ProfessorWorkspace";
import { businessDate } from "@/services/dailyContextRules";
import { professorAI } from "@/services/professorAI";
import {
  validatePrescriptionExercises,
  type PrescriptionExercise,
} from "../../../supabase/functions/_shared/professorContract";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { TrainingTechniquePicker } from "./TrainingTechniquePicker";
import type { CycleDraft } from "@/lib/cycleReview";
import { BaseWorkoutDayPicker } from "./BaseWorkoutDayPicker";
import { confirmedRead } from "@/lib/smartTreinoRead";
import { periodizationPhases, resolvePhaseIndex } from "@/lib/periodizationWorkout";
/** Linha legada fora do contrato não derruba o editor: coage ou descarta a linha. */
function sanitizeRows(raw: unknown): PrescriptionExercise[] {
  if (!Array.isArray(raw)) return [];
  const rows: PrescriptionExercise[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const e = item as Record<string, unknown>;
    const exerciseId = typeof e.exercise_id === "string" ? e.exercise_id : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(exerciseId)) continue;
    const sets = Number(e.sets), rest = Number(e.rest_seconds);
    rows.push({
      exercise_id: exerciseId,
      name: typeof e.name === "string" && e.name.trim() ? e.name : undefined,
      sets: Number.isInteger(sets) && sets >= 1 && sets <= 10 ? sets : 3,
      reps_range: typeof e.reps_range === "string" && e.reps_range.trim() ? e.reps_range.slice(0, 60) : "8-12",
      rest_seconds: Number.isInteger(rest) && rest >= 0 && rest <= 600 ? rest : 60,
      notes: typeof e.notes === "string" ? e.notes.slice(0, 1000) : undefined,
    });
    if (rows.length >= 40) break;
  }
  return rows;
}
type EditorOptions = { initialDate?: string; initialRecommendation?: string; embedded?: boolean; draftOnly?: boolean;
  initialAnnualSelection?: { planId: string; revision: string; phaseIndex: number };
  onDraftApproved?: (draft: CycleDraft) => void; onBusyChange?: (busy: boolean) => void };
export function ProfessorPrescription(options: EditorOptions = {}) {
  const w = useProfessorWorkspace();
  return w.selected ? (
    <Editor
      key={w.selected.id}
      athleteId={w.selected.id}
      name={w.selected.name}
      {...options}
    />
  ) : (
    <section className="space-y-3 rounded-xl border bg-card p-6" aria-label="Prescrever treino">
      <h2 className="text-lg font-semibold">Escolha o aluno para prescrever</h2>
      <p className="text-sm text-muted-foreground">
        A prescrição é sempre de um aluno: selecione no contexto acima ou abra a carteira.
        Sem aluno selecionado, nenhum treino é criado nem publicado.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button asChild><a href="/app/alunos">Abrir carteira de alunos</a></Button>
        <Button asChild variant="outline"><a href="/app/acompanhamento">Ver acompanhamento</a></Button>
      </div>
    </section>
  );
}
function Editor({ athleteId, name, initialDate, initialRecommendation, embedded, draftOnly, initialAnnualSelection, onDraftApproved, onBusyChange }: { athleteId: string; name: string } & EditorOptions) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const today = businessDate();
  const queryDate = initialDate ?? (embedded ? null : new URLSearchParams(location.search).get("date"));
  const [inlineRecommendation, setInlineRecommendation] = useState(initialRecommendation);
  const recParam = embedded ? inlineRecommendation ?? null : new URLSearchParams(location.search).get("recommendation");
  const recommendationId = isAthleteId(recParam) ? recParam : null;
  const review = useQuery({queryKey:['recommendation-scope',athleteId,recommendationId],enabled:!!recommendationId,queryFn:async()=>{
    const {data,error}=await supabase.from('training_adjustment_recommendations').select('athlete_id,week_start,status').eq('id',recommendationId!).eq('athlete_id',athleteId).single();
    if(error) throw error; return data;
  }});
  const initialExercise = new URLSearchParams(location.search).get('exercise');
  const templateId = new URLSearchParams(location.search).get("template");
  const templateKind = new URLSearchParams(location.search).get("templateKind");
  const [date, setDate] = useState(
      queryDate && /^\d{4}-\d{2}-\d{2}$/.test(queryDate) && queryDate >= today
        ? queryDate
        : businessDate(),
    ),
    [title, setTitle] = useState("Treino do dia"),
    [rows, setRows] = useState<PrescriptionExercise[]>([]),
    [search, setSearch] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState(false),
    [expected, setExpected] = useState<string | null>(null),
    [reload, setReload] = useState(0),
    [reviewed, setReviewed] = useState(false),
    [prompt, setPrompt] = useState(()=>(location.state as any)?.athleteId===athleteId?String((location.state as any)?.skillAnalysis||'').slice(0,2000):'');
  const requestId = useRef(crypto.randomUUID()),
    revision = useRef(0),
    writing = useRef(false),
    alive = useRef(true);
  const qc = useQueryClient();
  useEffect(() => { onBusyChange?.(busy); return () => onBusyChange?.(false); }, [busy, onBusyChange]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      revision.current++;
    };
  }, []);
  const [phaseIndex, setPhaseIndex] = useState("");
  const [techniqueIds, setTechniqueIds] = useState<string[]>([]);
  const [annualSource, setAnnualSource] = useState("");
  const annual = useQuery({
    queryKey: ["annual-draft-plan", user?.id, athleteId],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("periodization_annual_plans")
        .select("id,annual_goal,mesocycles,updated_at").eq("athlete_id", athleteId).eq("status", "active")
        .order("updated_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  // Fonte única de fases (mesma do diálogo/ciclo): entrada inválida ou índice
  // fora da lista nunca vira fase selecionada — era o crash/beco sem saída do Prescrever.
  const phases = periodizationPhases(annual.data?.mesocycles);
  const annualPhaseLabel = (index: number) => phases.find(phase => phase.index === index)?.label ?? null;
  const validPhaseIndex = resolvePhaseIndex(phases, phaseIndex);
  useEffect(() => {
    setPhaseIndex(initialAnnualSelection && annual.data && initialAnnualSelection.planId === annual.data.id && initialAnnualSelection.revision === annual.data.updated_at
      ? resolvePhaseIndex(periodizationPhases(annual.data?.mesocycles), initialAnnualSelection.phaseIndex) : "");
  }, [annual.data?.id, annual.data?.updated_at, annual.data?.mesocycles, initialAnnualSelection?.planId, initialAnnualSelection?.revision, initialAnnualSelection?.phaseIndex]);
  useEffect(() => { setAnnualSource(""); }, [date]);
  const catalog = useQuery({
    queryKey: ["exercise-catalog", search],
    queryFn: async () => {
      let q = supabase
        .from("exercises")
        .select("id,name")
        .order("name")
        .limit(30);
      if (search.trim())
        q = q.ilike("name", `%${search.trim().replace(/[%_]/g, "")}%`);
      const { data, error } = await q;
      if (error) throw error;
      return Array.isArray(data) ? data : [];
    },
  });
  const catalogView = confirmedRead(catalog.data, catalog.isPending, catalog.isError);
  useEffect(() => {
    let active = true;
    revision.current++;
    setLoading(true);
    setLoadError(false);
    setRows([]);
    setExpected(null);
    setReviewed(false);
    requestId.current = crypto.randomUUID();
    void (async () => {
      try {
        if (draftOnly && user) {
          const { data: saved, error: savedError } = await (supabase as any).from("student_workout_drafts")
            .select("title,exercises").eq("author_id", user.id).eq("athlete_id", athleteId).eq("workout_date", date).maybeSingle();
          if (savedError) throw savedError;
          if (!active) return;
          if (saved) {
            setTitle(typeof saved.title === "string" && saved.title.trim() ? saved.title : "Treino do dia");
            setRows(sanitizeRows(saved.exercises));
            return;
          }
        }
        const { data, error } = await supabase
          .from("daily_workouts")
          .select(
            "id,day_name,updated_at,created_at,workout_exercises(exercise_id,sets,reps_range,rest_seconds,notes,exercise_order,exercises(name))",
          )
          .eq("athlete_id", athleteId)
          .eq("workout_date", date)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        if (!active) return;
        setTitle(data?.day_name || "Treino do dia");
        setExpected(data?.updated_at || data?.created_at || null);
        const legacy = Array.isArray((data as any)?.workout_exercises) ? (data as any).workout_exercises : [];
        setRows(sanitizeRows(
          [...legacy]
            .filter((e: any) => e && typeof e === "object")
            .sort((a: any, b: any) => (Number(a.exercise_order) || 0) - (Number(b.exercise_order) || 0))
            .map((e: any) => ({ ...e, name: typeof e.exercises?.name === "string" ? e.exercises.name : undefined })),
        ));
      } catch {
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [athleteId, date, reload, draftOnly, user?.id]);
  function changed() {
    requestId.current = crypto.randomUUID();
    setReviewed(false);
  }
  function update(index: number, value: Partial<PrescriptionExercise>) {
    changed();
    setRows((list) =>
      list.map((r, i) => (i === index ? { ...r, ...value } : r)),
    );
  }
  async function generate(fromAnnual = false) {
    if (writing.current) return;
    const plan = annual.data;
    const phase = validPhaseIndex === "" ? null : annualPhaseLabel(Number(validPhaseIndex));
    if (fromAnnual && (!plan || !plan.updated_at || !phase)) {
      toast.error("Escolha uma fase válida do plano anual antes de gerar. O editor foi preservado.");
      return;
    }
    if (fromAnnual && rows.length && !window.confirm("Substituir os exercícios atuais no editor pelo novo rascunho?")) return;
    writing.current = true;
    setBusy(true);
    const request = revision.current;
    try {
      const result = await professorAI(
        athleteId,
        "draft_training",
        prompt || undefined,
        [],
        undefined,
        fromAnnual && plan?.updated_at ? { planId: plan.id, phaseIndex: Number(validPhaseIndex), date, revision: plan.updated_at } : undefined,
        undefined,
        techniqueIds,
      );
      if (!alive.current || request !== revision.current) return;
      if (!result.draft) throw new Error("Rascunho ausente");
      if (fromAnnual && (!result.annual_source || result.annual_source.planId !== plan?.id
        || result.annual_source.phaseIndex !== Number(validPhaseIndex) || result.annual_source.date !== date
        || result.annual_source.revision !== plan?.updated_at)) {
        throw new Error("O serviço não confirmou o plano e a fase usados. O editor foi preservado.");
      }
      const draftRows = sanitizeRows(result.draft.exercises);
      if (!draftRows.length) throw new Error("O rascunho veio sem exercícios utilizáveis. O editor foi preservado.");
      setRows(draftRows);
      setTitle(typeof result.draft.title === "string" && result.draft.title.trim() ? result.draft.title.slice(0, 120) : "Treino do dia");
      setAnnualSource(fromAnnual && phase ? phase : "");
      changed();
      toast.info("Rascunho pronto para revisão. Ainda não foi publicado.");
    } catch (e) {
      if (alive.current && request === revision.current)
        toast.error(e instanceof Error ? e.message : "Falha ao gerar.");
    } finally {
      writing.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function saveDraft(approve = false) {
    if (writing.current || !user) return;
    if (approve && !reviewed) return;
    writing.current = true;
    setBusy(true);
    try {
      const exercises = validatePrescriptionExercises(rows);
      if (!title.trim() || title.trim().length > 120) throw new Error("Informe um nome de treino com até 120 caracteres.");
      const { data: saved, error } = await (supabase as any)
        .from("student_workout_drafts")
        .upsert(
          {
            author_id: user.id,
            athlete_id: athleteId,
            workout_date: date,
            title,
            exercises: rows,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "author_id,athlete_id,workout_date" },
        )
        .select("id,title,workout_date,updated_at,exercises")
        .single();
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["cycle-week-drafts"] });
      if (alive.current) toast.success("Rascunho salvo. Ainda não publicado.");
      if (alive.current && approve) onDraftApproved?.(saved);
    } catch (e) {
      if (alive.current)
        toast.error((e as any)?.message || "Falha ao salvar rascunho.");
    } finally {
      writing.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function restoreDraft() {
    if (writing.current || !user) return;
    writing.current = true;
    setBusy(true);
    const request = revision.current;
    try {
      const { data, error } = await (supabase as any)
        .from("student_workout_drafts")
        .select("title,exercises")
        .eq("author_id", user.id)
        .eq("athlete_id", athleteId)
        .eq("workout_date", date)
        .maybeSingle();
      if (error) throw error;
      if (!alive.current || request !== revision.current) return;
      if (!data) return toast.info("Nenhum rascunho salvo para esta data.");
      setTitle(typeof data.title === "string" && data.title.trim() ? data.title : "Treino do dia");
      setRows(sanitizeRows(data.exercises));
      changed();
      toast.info("Rascunho recuperado para revisão.");
    } catch {
      if (alive.current) toast.error("Não foi possível recuperar o rascunho.");
    } finally {
      writing.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function importTemplate() {
    if (
      writing.current ||
      !isAthleteId(templateId) ||
      !["super_sets", "reference_series"].includes(templateKind || "")
    )
      return;
    if (
      rows.length &&
      !window.confirm(
        "Substituir os exercícios deste rascunho pelo modelo? A sessão publicada só muda após revisão e publicação.",
      )
    )
      return;
    writing.current = true;
    setBusy(true);
    const request = revision.current;
    try {
      const { data, error } = await supabase
        .from(templateKind as "super_sets" | "reference_series")
        .select("name,exercises")
        .eq("id", templateId)
        .single();
      if (error) throw error;
      const validated = validatePrescriptionExercises(data.exercises);
      const { data: catalogRows, error: catalogError } = await supabase
        .from("exercises")
        .select("id,name")
        .in(
          "id",
          validated.map((e) => e.exercise_id),
        );
      if (catalogError) throw catalogError;
      if (!alive.current || request !== revision.current) return;
      const names = new Map((catalogRows || []).map((e) => [e.id, e.name]));
      if (validated.some((e) => !names.has(e.exercise_id)))
        throw new Error("Modelo contém exercício indisponível.");
      setRows(
        validated.map((e) => ({
          ...e,
          name: names.get(e.exercise_id),
          notes:
            templateKind === "super_sets"
              ? `Super série: ${data.name}. ${e.notes || ""}`
              : e.notes,
        })),
      );
      setTitle(typeof data.name === "string" && data.name.trim() ? data.name.slice(0, 120) : "Treino do dia");
      changed();
      toast.info("Modelo carregado no rascunho. Revise antes de publicar.");
    } catch (e) {
      if (alive.current)
        toast.error((e as Error).message || "Modelo indisponível.");
    } finally {
      writing.current = false;
      if (alive.current) setBusy(false);
    }
  }
  const exerciseImported=useRef('');
  useEffect(()=>{if(loading||loadError||rows.length||!isAthleteId(initialExercise)||exerciseImported.current===`${athleteId}:${date}:${initialExercise}`)return;
    const key=`${athleteId}:${date}:${initialExercise}`;exerciseImported.current=key;let active=true;
    void supabase.from('exercises').select('id,name').eq('id',initialExercise).single().then(({data,error})=>{if(!active)return;if(error){toast.error('Exercício indisponível.');return;}setRows([{exercise_id:data.id,name:typeof data.name==='string'?data.name:undefined,sets:3,reps_range:String(data.name||'').toLowerCase().includes('prancha')?'20 s':'8-12',rest_seconds:60,notes:'Dose de referência: revisar conforme ficha do aluno.'}]);changed();});
    return()=>{active=false;};
  },[loading,loadError,athleteId,date,initialExercise]);
  const importedTemplate=useRef('');
  useEffect(()=>{const key=`${athleteId}:${date}:${templateId}:${templateKind}`;if(!loading&&!loadError&&!rows.length&&isAthleteId(templateId)&&['super_sets','reference_series'].includes(templateKind||'')&&importedTemplate.current!==key){importedTemplate.current=key;void importTemplate();}},[loading,loadError,athleteId,date,templateId,templateKind]);
  async function publish() {
    if (writing.current || !reviewed) return;
    if(date < today) {toast.error('Escolha hoje ou uma data futura para publicar.');return;}
    if(recommendationId && (review.isPending || review.isError || !review.data)) {toast.error('Não foi possível confirmar a recomendação deste aluno. Atualize a revisão.');return;}
    if(recommendationId && review.data) {
      const end=new Date(`${review.data.week_start}T12:00:00`);end.setDate(end.getDate()+6);
      const endDate=`${end.getFullYear()}-${String(end.getMonth()+1).padStart(2,'0')}-${String(end.getDate()).padStart(2,'0')}`;
      if(date<review.data.week_start || date>endDate){toast.error('Esta recomendação pertence a outra semana. Use “Nova prescrição de hoje” para revisar e publicar uma nova sessão.');return;}
    }
    let exercises: PrescriptionExercise[];
    try {
      exercises = validatePrescriptionExercises(rows);
    } catch (e) {
      toast.error((e as Error).message);
      return;
    }
    writing.current = true;
    setBusy(true);
    const request = revision.current;
    try {
      const args: any = {
        p_athlete_id: athleteId,
        p_date: date,
        p_title: title,
        p_exercises: exercises,
        p_request_id: requestId.current,
        p_expected_updated_at: expected,
      };
      if (recommendationId) args.p_recommendation_id = recommendationId;
      else args.p_athlete_id = athleteId;
      const { data, error } = await supabase.rpc(
        (recommendationId
          ? "fn_professor_publish_reviewed_adjustment"
          : "fn_professor_publish_workout") as any,
        args,
      );
      if (error) throw error;
      if (!(data as any)?.saved || (data as any)?.athlete_id !== athleteId)
        throw new Error("Publicação não confirmada");
      await qc.invalidateQueries({ queryKey: ["coach-student-context"] });
      if (!alive.current || request !== revision.current) return;
      toast.success("Treino publicado para " + name);
      setReload((v) => v + 1);
      window.dispatchEvent(new Event("9fit:workout-updated"));
    } catch (e) {
      if (alive.current && request === revision.current)
        toast.error(
          "Não foi possível publicar. " +
            ((e as any)?.message?.includes('adjustment_date_outside_review_week') ? 'A data está fora da semana revisada. Inicie uma nova prescrição de hoje.' : (e as any)?.message?.includes('workout_already_started') ? 'Esta sessão já foi iniciada. Escolha outra data para preservar a execução.' : (e as any)?.message || 'Tente novamente.'),
        );
    } finally {
      writing.current = false;
      if (alive.current) setBusy(false);
    }
  }
  return (
    <section className="nine-core-prescription space-y-4 border bg-card p-5">
      <header className="nine-core-editor-head">
        <div>
          <p className="nine-core-kicker">Sessão de treino</p>
          <h2 className="text-xl font-semibold">{name}</h2>
        </div>
        <span className="nine-core-editor-status">
          {reviewed ? "Revisão confirmada" : "Revisão pendente"}
        </span>
      </header>
      {recommendationId && (
        <p className="text-sm text-primary">
          Revisão manual de recomendação: a publicação também registrará a
          aplicação desta revisão.
          <Button type="button" variant="outline" className="ml-3" onClick={()=>{
            const next=new URLSearchParams(location.search);next.delete('recommendation');next.set('date',today);
            if (embedded) setInlineRecommendation(undefined);
            else navigate({pathname:location.pathname,search:next.toString()},{replace:true});
            setDate(today);changed();
          }}>Nova prescrição de hoje</Button>
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        {draftOnly ? "Revise este dia e salve sua aprovação. A entrega ao aluno só acontece na autorização final do ciclo." : <>A publicação grava a sessão que aparece no Train do aluno. Sessões
        iniciadas são preservadas; cada publicação guarda uma versão.
        </>}
      </p>
      <div className="flex flex-wrap gap-3">
        <label className="text-sm">
          Data em São Paulo
          <input
            aria-label="Data do treino"
            type="date"
            min={today}
            value={date}
            disabled={busy || draftOnly}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value);
            }}
            className="block rounded border bg-background p-2"
          />
        </label>
        <label className="flex-1 text-sm">
          Nome
          <input
            value={title}
            disabled={busy || loading}
            maxLength={120}
            onChange={(e) => {
              changed();
              setTitle(e.target.value);
            }}
            className="block w-full rounded border bg-background p-2"
          />
        </label>
      </div>
      {loading ? (
        <p>Carregando sessão…</p>
      ) : (
        <>
          {loadError && (
            <div role="alert" className="rounded-lg border p-3 text-sm">
              Não foi possível ler a sessão já publicada desta data. Monte e publique uma nova prescrição abaixo; se já existir sessão nesta data, a publicação é recusada sem sobrescrever nada.{" "}
              <Button variant="outline" onClick={() => setReload((v) => v + 1)}>Tentar ler novamente</Button>
            </div>
          )}
          {isAthleteId(templateId) && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void importTemplate()}
            >
              Carregar modelo selecionado para revisão
            </Button>
          )}
          <TrainingTechniquePicker value={techniqueIds} onChange={setTechniqueIds} disabled={busy} />
          {draftOnly && <BaseWorkoutDayPicker athleteId={athleteId}
            selection={annual.data && validPhaseIndex !== "" ? { planId: annual.data.id, revision: annual.data.updated_at, phaseIndex: Number(validPhaseIndex), date } : undefined}
            techniqueIds={techniqueIds} disabled={busy}
            onBusyChange={value => { writing.current = value; setBusy(value); }}
            onPrepared={draft => { setRows(draft.exercises); setTitle(draft.title); changed(); }} />}
          <details className="rounded-lg border p-3">
            <summary className="cursor-pointer">Pedir rascunho à IA</summary>
            <textarea
              aria-label="Orientações para rascunho"
              className="mt-3 w-full rounded border bg-background p-2"
              value={prompt}
              maxLength={2000}
              disabled={busy}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Objetivo desta sessão e orientações para revisão"
            />
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void generate(!!draftOnly && validPhaseIndex !== "")}
            >
              Gerar rascunho para revisar
            </Button>
          </details>
          <section className="space-y-2 rounded-lg border p-3" aria-label="Rascunho do plano anual">
            <h3 className="text-sm font-semibold">Rascunho do plano anual</h3>
            {annual.isPending ? <p className="text-sm">Consultando plano…</p>
              : annual.isError ? <Button variant="outline" onClick={() => void annual.refetch()}>Tentar consultar plano novamente</Button>
              : !phases.length ? <p className="text-sm text-muted-foreground">Nenhuma fase disponível em um plano anual ativo.</p>
              : <div className="flex flex-wrap items-end gap-2">
                <label className="min-w-0 flex-1 text-sm">Fase do plano
                  <select className="block min-h-11 w-full rounded border bg-background p-2" value={validPhaseIndex} disabled={busy || (draftOnly && !!initialAnnualSelection)} onChange={event => setPhaseIndex(event.target.value)}>
                    <option value="">Escolher fase</option>
                    {phases.map(phase => <option key={phase.index} value={phase.index}>{phase.index + 1} · {phase.label}</option>)}
                  </select>
                </label>
                <Button variant="outline" disabled={busy || annual.isFetching || validPhaseIndex === ""} onClick={() => void generate(true)}>Gerar do plano anual</Button>
              </div>}
            {annualSource && <p className="text-sm text-muted-foreground">Rascunho gerado com a fase {annualSource}. Revise antes de publicar.</p>}
          </section>
          <label className="block text-sm">
            Buscar exercício do acervo
            <input
              value={search}
              disabled={busy}
              onChange={(e) => setSearch(e.target.value)}
              className="mt-1 w-full rounded border bg-background p-2"
            />
          </label>
          <div className="max-h-40 overflow-auto rounded-lg border">
            {catalogView.state === "loading" ? (
              <p className="p-3">Buscando…</p>
            ) : catalogView.state === "unread" ? (
              <p role="alert" className="p-3">
                Catálogo indisponível. Isso não significa que o acervo está vazio.{" "}
                <button onClick={() => void catalog.refetch()}>
                  Tentar novamente
                </button>
              </p>
            ) : (
              <>
                {catalogView.state === "stale" && (
                  <p role="alert" className="p-3">
                    Não foi possível atualizar o catálogo. A última leitura confirmada continua na tela.{" "}
                    <button onClick={() => void catalog.refetch()}>Tentar novamente</button>
                  </p>
                )}
                {!(Array.isArray(catalogView.value) ? catalogView.value : []).filter((e) => e && typeof e.id === "string" && typeof e.name === "string" && e.name.trim()).length ? (
                  <p className="p-3">Nenhum exercício encontrado.</p>
                ) : (
                  (Array.isArray(catalogView.value) ? catalogView.value : []).filter((e) => e && typeof e.id === "string" && typeof e.name === "string" && e.name.trim()).map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      disabled={busy || rows.length >= 40}
                      onClick={() => {
                        changed();
                        setRows((list) => [
                          ...list,
                          {
                            exercise_id: e.id,
                            name: e.name,
                            sets: 3,
                            reps_range: "8-12",
                            rest_seconds: 60,
                          },
                        ]);
                      }}
                      className="block w-full border-b p-2 text-left text-sm hover:bg-muted"
                    >
                      + {e.name}
                    </button>
                  ))
                )}
              </>
            )}
          </div>
          {!rows.length && (
            <p className="text-sm text-muted-foreground">
              Adicione exercícios ou gere um rascunho para revisão.
            </p>
          )}
          <ol className="nine-core-exercise-list space-y-3">
            {rows.map((r, index) => (
              <li key={index} className="rounded-lg border p-3">
                <div className="flex justify-between gap-3">
                  <strong>
                    {index + 1}. {r.name || "Exercício do acervo"}
                  </strong>
                  <button
                    disabled={busy}
                    onClick={() => {
                      changed();
                      setRows((list) => list.filter((_, i) => i !== index));
                    }}
                    className="text-sm text-destructive"
                  >
                    Remover
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {[
                    ["Séries", "sets", "number"],
                    ["Repetições", "reps_range", "text"],
                    ["Descanso (s)", "rest_seconds", "number"],
                  ].map(([label, key, type]) => (
                    <label key={key} className="text-xs">
                      {label}
                      <input
                        aria-label={`${label} de ${r.name || "exercício"}`}
                        type={type}
                        disabled={busy}
                        value={(r as any)[key]}
                        onChange={(e) =>
                          update(index, {
                            [key]:
                              type === "number"
                                ? Number.isFinite(Number(e.target.value)) && e.target.value !== ""
                                  ? Number(e.target.value)
                                  : key === "sets" ? 1 : 0
                                : e.target.value,
                          })
                        }
                        className="mt-1 block min-h-11 w-full min-w-0 rounded border bg-background p-2"
                      />
                    </label>
                  ))}
                </div>
                <details><summary className="mt-2 cursor-pointer text-sm">Orientação técnica</summary>
                <textarea
                  aria-label={`Orientação de ${r.name || "exercício"}`}
                  placeholder="Orientação técnica"
                  value={r.notes || ""}
                  maxLength={1000}
                  disabled={busy}
                  onChange={(e) => update(index, { notes: e.target.value })}
                  className="mt-2 w-full rounded border bg-background p-2 text-sm"
                /></details>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={busy || !rows.length}
              onClick={() => void saveDraft()}
            >
              Salvar rascunho
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void restoreDraft()}
            >
              Recuperar rascunho desta data
            </Button>
          </div>
          <footer className="nine-core-publish space-y-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={reviewed}
                disabled={busy}
                onChange={(e) => setReviewed(e.target.checked)}
              />
              {draftOnly ? "Revisei os exercícios, a dose, as técnicas e as restrições deste dia." : "Revisei aluno, data, restrições e parâmetros antes da publicação."}
            </label>
            <Button
              disabled={busy || !reviewed || !rows.length || !title.trim()}
              onClick={() => draftOnly ? void saveDraft(true) : void publish()}
            >
              {busy ? "Aguarde…" : draftOnly ? "Salvar e aprovar este dia" : "Publicar no app de " + name}
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => setReload((v) => v + 1)}
            >
              Recarregar sessão
            </Button>
          </footer>
        </>
      )}
    </section>
  );
}
