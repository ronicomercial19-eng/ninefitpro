import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { businessDate } from "@/services/dailyContextRules";
import {
  type CoverageRead,
  coverageReadState,
} from "@/components/9fit/hubQuickCoverage";
import { Button } from "@/components/ui/button";
import { HubRecordBars } from "./HubRecordBars";
import { HubRhythmPanel } from "./HubRhythmPanel";
import {
  rhythmCategories,
  rhythmRows,
  rhythmWeek,
  type RhythmEntry,
} from "./hubRhythm";

const categories = rhythmCategories;
type Category = (typeof categories)[number];
type Entry = RhythmEntry;
type Meal = { name: string; time?: string };
const source = "fitpro_hub_quick";

export function HubQuickRecords({
  athleteId,
  userId,
  onToday,
  initialFocus,
}: {
  athleteId: string;
  userId: string;
  /** Deep link de push: abre já no registro de 1 toque da categoria. */
  initialFocus?: "agua" | "refeicao" | "mente";
  onToday?: (snapshot: {
    athleteId: string;
    date: string;
    records: Category[];
  }) => void;
}) {
  const [clock, setClock] = useState(() => new Date());
  const date = businessDate(clock);
  const first = new Date(date + "T12:00:00Z");
  first.setUTCDate(first.getUTCDate() - 6);
  const start = first.toISOString().slice(0, 10);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [planId, setPlanId] = useState<string>();
  const [meals, setMeals] = useState<Meal[]>([]);
  const [choice, setChoice] = useState(false);
  const [busy, setBusy] = useState<Category>();
  const [failure, setFailure] = useState<Category>();
  const [loadError, setLoadError] = useState(false);
  const [planUnread, setPlanUnread] = useState(false);
  const pending = useRef<{ key: string; id: string } | null>(null);
  const locked = useRef(false);
  const request = useRef(0);
  const contextKey = `${athleteId}:${userId}:${date}`;
  const [readyContext, setReadyContext] = useState<string>();
  const [selected, setSelected] = useState(date);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [entireWeek, setEntireWeek] = useState(false);
  const dates = rhythmWeek(date);
  const selectedDate = dates.includes(selected) ? selected : date;

  async function refresh() {
    const sequence = ++request.current;
    const [water, nutrition, workouts, quick, diet] = await Promise.all([
      supabase
        .from("hydration_logs")
        .select("id,log_date,amount_ml")
        .eq("athlete_id", athleteId)
        .gte("log_date", start)
        .lte("log_date", date),
      supabase
        .from("nutrition_logs")
        .select("date,meal_name")
        .eq("athlete_id", athleteId)
        .gte("date", start)
        .lte("date", date),
      supabase
        .from("workout_executions")
        .select("workout_date")
        .eq("athlete_id", athleteId)
        .eq("status", "completed")
        .eq("completion_valid", true)
        .gte("workout_date", start)
        .lte("workout_date", date),
      supabase
        .from("master_registry")
        .select("id,payload")
        .eq("user_id", userId)
        .eq("source", source)
        .eq("payload->>athlete_id", athleteId)
        .gte("payload->>date", start)
        .lte("payload->>date", date),
      supabase
        .from("vw_fitpro_diet_context")
        .select("diet_assignment_id,diet_data,start_date,end_date,is_active")
        .eq("athlete_id", athleteId)
        .maybeSingle(),
    ]);
    if (sequence !== request.current) return;
    if ([water, nutrition, workouts, quick].some((result) => result.error)) {
      setLoadError(true);
      return;
    }
    setLoadError(false);
    const records: Entry[] = [
      ...(water.data ?? []).map((row) => ({
        hydrationId: row.id,
        category: "Água" as const,
        date: row.log_date,
        label: row.amount_ml + " ml",
        amountMl: Number(row.amount_ml),
      })),
      ...(nutrition.data ?? []).map((row) => ({
        category: "Nutrição" as const,
        date: row.date,
        label: row.meal_name,
      })),
      ...(workouts.data ?? []).map((row) => ({
        category: "Treino" as const,
        date: row.workout_date,
        label: "Sessão concluída",
      })),
    ];
    for (const row of quick.data ?? []) {
      const value = row.payload as Partial<Entry> | null;
      if (
        value?.category &&
        categories.includes(value.category) &&
        value.date &&
        value.label
      )
        records.push({ ...(value as Entry), quickId: row.id });
    }
    const plan = diet.data;
    setPlanUnread(!!diet.error);
    if (!diet.error) {
      setPlanId(plan?.diet_assignment_id ?? undefined);
      const data = plan?.diet_data as { meals?: Meal[] } | null;
      setMeals(
        plan?.is_active &&
          (!plan.start_date || plan.start_date <= date) &&
          (!plan.end_date || plan.end_date >= date) &&
          Array.isArray(data?.meals)
          ? data.meals.filter(
              (meal) => typeof meal?.name === "string" && meal.name.trim()
            )
          : []
      );
    }
    setEntries(records);
    setReadyContext(contextKey);
    onToday?.({
      athleteId,
      date,
      records: categories.filter((category) =>
        records.some((row) => row.date === date && row.category === category)
      ),
    });
  }

  useEffect(() => {
    void refresh();
    const events = [
      "9fit:sync_updated",
      "9fit:nutrition-updated",
      "9fit:workout-updated",
      "9fit:water-updated",
      "9fit:hydration-updated",
    ];
    const update = () => void refresh();
    events.forEach((event) => window.addEventListener(event, update));
    const onVisible = () => {
      if (document.visibilityState === "visible") update();
    };
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => setClock(new Date()), 15_000);
    return () => {
      ++request.current;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      events.forEach((event) => window.removeEventListener(event, update));
    };
  }, [athleteId, userId, date]);

  // Push deep link: refeição já abre a escolha; água/mente focam o botão
  // de 1 toque. Não registra sozinho — o toque do aluno confirma.
  const focusApplied = useRef(false);
  useEffect(() => {
    if (!initialFocus || focusApplied.current || readyContext !== contextKey) return;
    focusApplied.current = true;
    if (initialFocus === "refeicao") setChoice(true);
    const target = { agua: "Água", refeicao: "Nutrição", mente: "Mente" }[initialFocus];
    document.querySelector<HTMLElement>(`[data-push-focus="${target}"]`)
      ?.focus({ preventScroll: true });
  }, [initialFocus, readyContext, contextKey]);

  const today = entries.filter((row) => row.date === date);
  const now = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  }).format(clock);
  const minute = (time: string) =>
    Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const nearby = meals.filter(
    (meal) =>
      meal.time &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(meal.time) &&
      Math.abs(minute(meal.time) - minute(now)) <= 60
  );
  const suggested = nearby.length === 1 ? nearby[0] : undefined;

  async function save(category: Category, label: string) {
    if (locked.current || businessDate() !== date) return;
    locked.current = true;
    setBusy(category);
    setFailure(undefined);
    const key = JSON.stringify([date, category, label]);
    if (pending.current?.key !== key)
      pending.current = { key, id: crypto.randomUUID() };
    const id = pending.current.id;
    try {
      const result =
        category === "Água"
          ? await supabase.from("hydration_logs").insert({
              id,
              athlete_id: athleteId,
              log_date: date,
              amount_ml: 500,
            })
          : category === "Nutrição"
          ? await supabase.rpc("fn_hub_confirm_meal" as any, {
              p_id: id,
              p_plan: planId,
              p_date: date,
              p_name: label,
            })
          : await supabase.from("master_registry").insert({
              id,
              user_id: userId,
              source,
              event_type: "hub_quick_record",
              payload: {
                category,
                date,
                label,
                athlete_id: athleteId,
                self_reported: true,
              },
            });
      if (result.error && result.error.code !== "23505") throw result.error;
      pending.current = null;
      setChoice(false);
      await refresh();
      window.dispatchEvent(new Event("9fit:sync_updated"));
    } catch {
      setFailure(category);
      if (category === "Nutrição") await refresh();
    } finally {
      locked.current = false;
      setBusy(undefined);
    }
  }

  const [deleteError, setDeleteError] = useState(false);
  async function remove(entry: Entry) {
    if (
      (!entry.quickId && !entry.hydrationId) ||
      locked.current ||
      !window.confirm("Excluir este registro?")
    )
      return;
    locked.current = true;
    setBusy(entry.category);
    setDeleteError(false);
    try {
      const { data, error } = entry.hydrationId
        ? await supabase
            .from("hydration_logs")
            .delete()
            .eq("id", entry.hydrationId)
            .eq("athlete_id", athleteId)
            .select("id")
            .maybeSingle()
        : await supabase
            .from("master_registry")
            .delete()
            .eq("id", entry.quickId!)
            .eq("user_id", userId)
            .eq("source", source)
            .select("id")
            .maybeSingle();
      if (error || !data) throw error ?? new Error("Registro não encontrado.");
      await refresh();
      window.dispatchEvent(new Event("9fit:sync_updated"));
    } catch {
      setDeleteError(true);
    } finally {
      locked.current = false;
      setBusy(undefined);
    }
  }

  const buttons = [
    { category: "Água" as const, action: "+500 ml", label: "500 ml" },
    {
      category: "Nutrição" as const,
      action: suggested ? "Fiz: " + suggested.name : "Escolher refeição",
      label: suggested?.name,
    },
    {
      category: "Treino" as const,
      action: "Treinei hoje",
      label: "Treino autorrelatado",
    },
    {
      category: "Mente" as const,
      action: "Fiz uma pausa",
      label: "Pausa mental",
    },
  ];

  const confirmedWeek = readyContext === contextKey;
  const coverageRead: CoverageRead = coverageReadState(
    confirmedWeek,
    loadError
  );
  const explored = rhythmRows(entries, dates, selectedDate, entireWeek);

  return (
    <section className="hub-rhythm space-y-4" aria-label="Seu ritmo">
      <header className="space-y-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
          01 / Registrar hoje
        </p>
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          O que aconteceu no seu dia?
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Adicione o que você fez. Abra o cabeçalho de gráficos para explorar os
          registros confirmados.
        </p>
      </header>
      <h3 className="sr-only">Registro rápido</h3>
      {deleteError && (
        <p role="alert">
          Não foi possível excluir o registro. Tente novamente.
        </p>
      )}
      {loadError && (
        <Button
          variant="link"
          className="h-auto min-h-11 whitespace-normal"
          onClick={() => void refresh()}
        >
          Não foi possível atualizar. Tentar novamente
        </Button>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {buttons.map(({ category, action, label }) => {
          const rows = today.filter((row) => row.category === category);
          const done =
            category === "Nutrição"
              ? rows.some((row) => row.label === label)
              : category !== "Água" && rows.length > 0;
          const nutritionBlocked = category === "Nutrição" && planUnread;
          return (
            <Button
              variant="outline"
              key={category}
              type="button"
              data-push-focus={category}
              disabled={
                !!busy ||
                done ||
                loadError ||
                readyContext !== contextKey ||
                nutritionBlocked
              }
              className="h-auto min-h-20 min-w-0 flex-col items-start gap-1 whitespace-normal rounded-xl border border-border/10 bg-card p-3 text-left text-sm disabled:opacity-75"
              onClick={() =>
                label
                  ? void save(category, label)
                  : setChoice((value) => !value)
              }
            >
              <span className="block text-xs text-muted-foreground">
                {category}
              </span>
              <strong className="text-primary">
                {busy === category
                  ? "Salvando…"
                  : failure === category
                  ? "Tentar novamente"
                  : nutritionBlocked
                  ? "Plano não confirmado"
                  : done
                  ? "Registrado"
                  : action}
              </strong>
              {!!rows.length && (
                <span className="block text-xs text-muted-foreground">
                  {category === "Água"
                    ? rows.reduce(
                        (total, row) => total + (row.amountMl ?? 0),
                        0
                      ) + " ml hoje"
                    : rows.at(-1)?.label}
                </span>
              )}
            </Button>
          );
        })}
      </div>
      {choice && !planUnread && (
        <div className="flex flex-wrap gap-2" aria-label="Escolher refeição">
          {meals.map((meal, index) => (
            <Button
              variant="outline"
              key={index}
              type="button"
              className="h-auto min-h-11 whitespace-normal rounded-lg"
              disabled={
                !!busy ||
                today.some(
                  (row) =>
                    row.category === "Nutrição" && row.label === meal.name
                )
              }
              onClick={() => void save("Nutrição", meal.name)}
            >
              {meal.name}
            </Button>
          ))}
          {!meals.length && (
            <a className="text-sm text-primary" href="/9fit/dieta?action=log">
              Registrar refeição no diário
            </a>
          )}
        </div>
      )}
      <HubRhythmPanel
        entries={entries}
        endDate={date}
        selectedDate={selectedDate}
        onSelectDate={setSelected}
        read={coverageRead}
      >
        <details className="rounded-xl border border-border/10 p-3">
          <summary className="hub-rhythm-summary min-h-11 cursor-pointer text-sm font-semibold">
            Explorar registros
          </summary>
          {coverageRead === "ready" && (
            <HubRecordBars
              entries={entries}
              endDate={date}
              selectedDate={selectedDate}
              onSelectDate={(day) => {
                setSelected(day);
                setEntireWeek(false);
                setRecordsOpen(true);
              }}
            />
          )}
          <details
            open={recordsOpen}
            onToggle={(event) => setRecordsOpen(event.currentTarget.open)}
            className="mt-3"
          >
            <summary className="min-h-11 cursor-pointer py-3 text-xs text-muted-foreground">
              Consultar registros e exclusões
            </summary>
            <div
              className="mt-2 flex flex-wrap gap-2"
              role="group"
              aria-label="Filtrar registros"
            >
              <Button
                variant="outline"
                aria-pressed={!entireWeek}
                onClick={() => setEntireWeek(false)}
              >
                Dia selecionado
              </Button>
              <Button
                variant="outline"
                aria-pressed={entireWeek}
                onClick={() => setEntireWeek(true)}
              >
                Semana inteira
              </Button>
            </div>
            {coverageRead !== "ready" ? (
              <p className="py-3 text-sm text-muted-foreground">
                {coverageRead === "loading"
                  ? "Carregando registros…"
                  : "Registros indisponíveis. Tente atualizar."}
              </p>
            ) : !explored.length ? (
              <p className="py-3 text-sm text-muted-foreground">
                Sem registro {entireWeek ? "nesta semana" : "neste dia"}.
              </p>
            ) : (
              <ul className="mt-3 space-y-2 text-sm">
                {explored.map((row, index) => (
                  <li
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-border/10 py-2"
                    key={row.quickId ?? row.hydrationId ?? index}
                  >
                    <span className="min-w-0 break-words">
                      {row.date.split("-").reverse().join("/")} · {row.category}{" "}
                      · {row.label}
                    </span>
                    {(row.quickId || row.hydrationId) && (
                      <Button
                        variant="ghost"
                        disabled={!!busy}
                        onClick={() => void remove(row)}
                      >
                        Excluir {row.label}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </details>
        </details>
      </HubRhythmPanel>
    </section>
  );
}
