import { answerSuffix } from "@/lib/readinessAnswer";
import { businessDate } from "@/services/dailyContextRules";
import { withAthlete } from "@/lib/professorWorkspace";
import { PDIWizard } from "./PDIWizard";
import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import { RefreshCw, ChevronDown, Activity, ArrowUpRight } from "lucide-react";
import { useReadiness } from "@/hooks/useReadiness";
import { readinessRpc, refreshReadiness } from "@/services/readiness";
import { supabase } from "@/integrations/supabase/client";
import { withTimeout } from "@/lib/withTimeout";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
const InlineCheckin = lazy(() =>
  import("./EmojiCalibrationQuiz").then((m) => ({
    default: m.EmojiCalibrationQuiz,
  }))
);
const labels: Record<string, string> = {
  sleep: "Sono",
  energy: "Energia",
  mood: "Humor",
  motivation: "Motivação",
  pain: "Conforto corporal",
  pain_location: "Local da dor",
  last_completed_workout_date: "Último treino concluído",
  days_since_last_training: "Dias desde o último treino",
  capacity_pillar: "Pilar para revisar",
  capacity_value: "Score do pilar",
  capacity_source: "Origem da avaliação",
  time_budget_seconds: "Tempo disponível em segundos",
  alert_reported: "Sinal de alerta relatado",
};
const duration = (seconds: number) =>
  seconds < 120
    ? `${Math.round(seconds)} s`
    : `${(seconds / 60).toFixed(1)} min`;
const modes = {
  low: "Sessão conservadora · recuperação",
  balanced: "Sessão equilibrada",
  power: "Sessão com estímulo adicional",
};
const flags: Record<string, string> = {
  training_alert_reported:
    "Há um sinal de alerta relatado. Interrompa o treino e procure atendimento.",
  timed_session_review:
    "A sessão usa tempo ou ritmo: o professor precisa confirmar essas doses; a Sync não converte duração em séries.",
  persistent_pain_review:
    "Dor alta em três dias: procure orientação do professor e avaliação profissional.",
  no_failure_sets: "Hoje, evite séries até a falha.",
  capacity_focus_review:
    "O histórico aponta um pilar para reforço. O professor pode incluir esse trabalho no bloco de preparação, preservando o treino principal.",
  reconfirm_energy: "Confirme como está sua energia agora.",
  confirm_repeated_answers:
    "Suas respostas se repetem há cinco dias. Confira se ainda descrevem você.",
  coach_review_trend:
    "Seus sinais permaneceram baixos. Converse com o professor.",
  returning_to_training: "Retorno ao treino: progressão conservadora.",
  training_history_unavailable:
    "Ainda não há histórico de treino concluído suficiente para calibrar a progressão.",
  pdi_not_confirmed:
    "O perfil de recuperação ainda não foi confirmado e não entra nos ajustes.",
  increase_not_authorized:
    "A Sync não aumentou o volume porque um critério de prontidão não foi atendido.",
};

// Estilos compartilhados (direção de arte 9FIT: chips/botões com borda laranja fina, eyebrow mono).
const eyebrow = "text-[9px] font-data tracking-[0.3em] text-primary/80";
const ghostBtn =
  "inline-flex min-h-10 items-center rounded-xl border border-primary/30 px-3 text-[11px] font-display uppercase tracking-widest text-primary disabled:opacity-50";
const primaryBtn =
  "min-h-11 w-full rounded-xl bg-primary px-4 text-[11px] font-display uppercase tracking-widest text-primary-foreground disabled:opacity-50";
const mutedBtn =
  "text-[11px] text-muted-foreground underline underline-offset-2 disabled:opacity-50";

export function ReadinessCard({
  athleteId,
  coach = false,
  compact = false,
}: {
  athleteId: string;
  coach?: boolean;
  compact?: boolean;
}) {
  const query = useReadiness(athleteId);
  const [checkinOpen, setCheckinOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [details, setDetails] = useState(false);
  // Treino primeiro: ficha recolhida por padrão (resumo de uma linha), abre no clique. Coach vê aberta.
  const [expanded, setExpanded] = useState(coach);
  const [original, setOriginal] = useState<any[] | null>(null);
  const [reviewPdi, setReviewPdi] = useState(false);
  const state = query.data;
  const d = state?.decision;
  async function action(fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
      await refreshReadiness(athleteId);
      await query.refetch();
      window.dispatchEvent(new Event("9fit:workout-updated"));
    } catch {
      setError(
        "Não foi possível confirmar a alteração. Confira a ficha e tente novamente."
      );
      await query.refetch();
    } finally {
      setBusy(false);
    }
  }
  async function viewOriginal() {
    if (!d?.applied_workout_id) return;
    setError("");
    try {
      const { data, error } = await withTimeout(
        supabase
          .from("daily_workouts")
          .select("changes_json")
          .eq("id", d.applied_workout_id)
          .single()
      );
      if (error) throw error;
      const saved = (data?.changes_json as any)?.readiness?.base_exercises;
      setOriginal(Array.isArray(saved) ? saved : []);
    } catch {
      setError("Não foi possível consultar o treino original.");
    }
  }
  if (query.isPending)
    return (
      <p className="text-sm text-muted-foreground" role="status">
        Consultando a Sync do treino…
      </p>
    );
  if (query.isError)
    return (
      <button
        type="button"
        className={ghostBtn}
        onClick={() => void query.refetch()}
      >
        Não foi possível ler os ajustes da Sync. Tentar novamente
      </button>
    );

  const statusText = !d
    ? ""
    : d.status === "applied"
    ? d.duration_seconds_base && d.duration_seconds_applied != null
      ? `Duração prescrita: ${duration(d.duration_seconds_base)} → ${duration(
          d.duration_seconds_applied
        )} · ${d.volume_pct_applied}%. Séries preservadas.`
      : `${d.applied_sets - d.base_sets} séries · ${
          d.volume_pct_applied
        }% de volume em relação ao treino original.`
    : d.status === "shadow"
    ? `Proposta de ${d.volume_pct_total}% de volume registrada. O treino original foi mantido.`
    : d.status === "skipped_locked"
    ? coach ? "A sessão do aluno já foi iniciada ou está protegida. A Sync fica como orientação, sem alterar a sessão." : "Seu treino está iniciado ou protegido pelo professor. A Sync fica como orientação, sem alterar a sessão."
    : d.status === "skipped_review"
    ? "Esta sessão pede revisão do professor antes de aplicar ajustes."
    : d.status === "skipped_changed"
    ? "O professor modificou esta prescrição. Revise com ele antes de aplicar outro ajuste."
    : coach ? "Sync do aluno registrada. O ajuste será considerado quando houver treino disponível." : "Sua Sync está registrada. O ajuste será considerado quando houver treino disponível.";
  const reasonsText = !d
    ? ""
    : d.reasons
        .filter((r) =>
          d.volume_pct_total < 0 ? r.volume_pct < 0 : r.volume_pct > 0
        )
        .slice(0, 2)
        .map(
          (r) => `${r.message || labels[r.signal] || "Sinal do dia"}${answerSuffix(r.answer)}`
        )
        .join(" · ");

  // Resumo de uma linha: a ficha não ocupa a tela antes do treino.
  if (d && !expanded) {
    const alerts = d.flags.filter((f) =>
      ["training_alert_reported", "persistent_pain_review", "coach_review_trend"].includes(f)
    );
    return (
      <section className="space-y-2">
        <button
          type="button"
          aria-expanded={false}
          onClick={() => setExpanded(true)}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-card px-4 min-h-11 text-left"
        >
          <span className="truncate text-xs text-muted-foreground">
            <span className="font-semibold uppercase tracking-wider text-primary">
              {d.status === "applied" ? "Ajuste aplicado" : "Sync registrada"}
            </span>{" "}
            · {modes[d.mode]} · {statusText}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-display uppercase tracking-widest text-primary">
            Ver ficha <ChevronDown className="h-4 w-4" />
          </span>
        </button>
        {alerts.map((f) => (
          <p key={f} role="alert" className="rounded-xl border border-amber-400/40 bg-amber-400/5 p-3 text-sm text-amber-200">
            {flags[f]}
          </p>
        ))}
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      </section>
    );
  }

  return (
    <section className="readiness-session-card relative overflow-hidden rounded-3xl border border-primary/25 bg-card bg-[radial-gradient(ellipse_at_top_right,hsl(var(--primary)/0.12),transparent_65%)] p-4 sm:p-5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className={`${eyebrow} flex items-center gap-2`}>
            <Activity size={15} aria-hidden="true" />
            SYNC / DECISÃO DA SESSÃO
          </p>
          <p className="mt-4 inline-block rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-primary">
            {d
              ? d.status === "applied" ? "Ajuste aplicado" : "Análise registrada"
              : !state?.preferences?.enabled ? "Personalização desativada" : "Antes da sessão"}
          </p>
          <h3
            className={`${
              compact ? "hidden" : ""
            } mt-3 max-w-sm font-display text-xl font-semibold leading-tight tracking-tight text-foreground sm:text-2xl`}
          >
            {coach
              ? "Como o aluno chega para treinar hoje"
              : !state?.preferences?.enabled
              ? "Seu momento. Seu ritmo."
              : !d
              ? "Como você chega para treinar hoje?"
              : "Seu treino, no ritmo de hoje."}
          </h3>
        </div>
        <button
          type="button"
          className={ghostBtn}
          disabled={busy}
          onClick={() => void action(() => Promise.resolve())}
        >
          <RefreshCw
            className={`mr-1.5 h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`}
          />
          Atualizar
        </button>
        {d && (
          <button type="button" className={ghostBtn} aria-expanded={true} onClick={() => setExpanded(false)}>
            Recolher ficha
          </button>
        )}
      </div>
      {!state?.preferences?.enabled ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {coach
              ? "O aluno ainda não autorizou a personalização pela Sync."
              : "A Sync cruza seu check-in com a prescrição para avaliar ajustes nas séries, no descanso e no aquecimento. Você decide quando ativar."}
          </p>
          {!coach && (
            <>
              <label className="flex gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  className="mt-0.5 accent-primary"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                Autorizo o uso desses sinais para os ajustes explicados no meu
                treino e acompanhamento pelo meu professor.
              </label>
              <button
                className={primaryBtn}
                disabled={!consent || busy}
                onClick={() =>
                  void action(() =>
                    readinessRpc("fn_set_readiness_preferences", {
                      p_enabled: true,
                    })
                  )
                }
              >
                Ativar personalização pela Sync
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          {d && (
            <p className="text-xs text-muted-foreground">
              Decisão de{" "}
              {new Date(`${d.decision_date}T12:00:00`).toLocaleDateString(
                "pt-BR"
              )}
              {d.decision_date !== businessDate()
                ? " · Última decisão disponível; atualize para conferir a sessão atual."
                : " · Confira o efeito na ficha antes de começar."}
            </p>
          )}
          {d ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-primary/20 bg-primary/[0.06] p-4 space-y-1.5">
                <p className={eyebrow}>
                  {d.status === "applied"
                    ? "ALTERAÇÃO APLICADA"
                    : "DECISÃO REGISTRADA · CONFIRA O STATUS"}
                </p>
                <p className="font-display text-base text-foreground">
                  {modes[d.mode]}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {statusText}
                </p>
                {d.status === "applied" &&
                  (d.rest_delta_s > 0 || d.warmup_add_min > 0) && (
                    <p className="text-xs text-muted-foreground">
                      Descanso adicional: {d.rest_delta_s}s · aquecimento
                      adicional: {d.warmup_add_min} min.
                    </p>
                  )}
                {reasonsText && (
                  <p className="text-[11px] text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      Por que essa decisão:{" "}
                    </span>
                    {reasonsText}
                  </p>
                )}
              </div>
              <p
                className={`${
                  compact ? "hidden" : ""
                } text-[11px] leading-relaxed text-muted-foreground`}
              >
                O SYNC resume os sinais e registros do dia. A decisão desta
                sessão também considera o histórico recente, a recuperação e as
                regras da prescrição. Antes de começar, confira a ficha abaixo:
                só o status “Alteração aplicada” confirma que a sessão foi
                modificada.
              </p>
              {d.flags
                .filter((f) =>
                  [
                    "training_alert_reported",
                    "persistent_pain_review",
                    "coach_review_trend",
                  ].includes(f)
                )
                .map((f) => (
                  <p
                    key={f}
                    role="alert"
                    className="rounded-xl border border-amber-400/40 bg-amber-400/5 p-3 text-sm text-amber-200"
                  >
                    {flags[f]}
                  </p>
                ))}
              <div className="flex flex-wrap gap-2">
                {(d.gate_level > 0 ||
                  d.flags.includes("timed_session_review")) && (
                  <Link
                    className={ghostBtn}
                    to={
                      coach
                        ? withAthlete("/app/acompanhamento", athleteId)
                        : "/9fit/ajuste-treino"
                    }
                  >
                    Revisar a sessão
                  </Link>
                )}
                {d.status === "applied" && d.applied_workout_id && (
                  <button
                    type="button"
                    disabled={busy}
                    className={ghostBtn}
                    onClick={() =>
                      void action(() =>
                        readinessRpc("fn_revert_readiness_workout", {
                          p_daily_workout_id: d.applied_workout_id,
                        })
                      )
                    }
                  >
                    Restaurar original
                  </button>
                )}
                {d.applied_workout_id && (
                  <button
                    type="button"
                    className={ghostBtn}
                    onClick={() => void viewOriginal()}
                  >
                    Ver treino original
                  </button>
                )}
              </div>
              <button
                type="button"
                className="flex w-full items-center justify-between rounded-xl border border-white/10 px-3 min-h-10 text-[11px] font-display uppercase tracking-widest text-muted-foreground"
                aria-expanded={details}
                onClick={() => setDetails(!details)}
              >
                {details ? "Ocultar detalhes" : "Motivos e dados usados hoje"}
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${
                    details ? "rotate-180" : ""
                  }`}
                />
              </button>
              {details && (
                <div className="space-y-3">
                  <dl className="divide-y divide-white/[0.06] rounded-xl border border-white/10 px-3">
                    {Object.entries(d.inputs).map(([k, v]) => (
                      <div
                        key={k}
                        className="flex items-center justify-between gap-3 py-2 text-xs"
                      >
                        <dt className="text-muted-foreground">
                          {labels[k] || "Informação complementar"}
                        </dt>
                        <dd className="font-mono tabular-nums text-foreground">
                          {v == null
                            ? "Não informado"
                            : v === true || v === "true"
                            ? "Sim"
                            : v === false || v === "false"
                            ? "Não"
                            : String(v)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {d.flags
                    .filter((f) => flags[f])
                    .map((f) => (
                      <p
                        key={f}
                        className="rounded-xl border border-primary/20 bg-primary/[0.05] p-3 text-xs text-muted-foreground"
                      >
                        {flags[f]}
                      </p>
                    ))}
                  <p className="text-[10px] font-mono text-muted-foreground">
                    Regras: {d.rule_set_version}. Os ajustes partem sempre do
                    treino original.
                  </p>
                </div>
              )}
              {coach && d.applied_workout_id && (
                <p className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-muted-foreground">
                  A Sync ajusta o volume para cima ou para baixo conforme a
                  leitura do dia. Treinos iniciados e prescrições protegidas
                  permanecem intactos.
                </p>
              )}
              {original && (
                <div className="space-y-2 rounded-2xl border border-white/10 p-3">
                  <p className={eyebrow}>PRESCRIÇÃO ORIGINAL</p>
                  {original.length ? (
                    original.map((e, i) => (
                      <p className="text-xs text-foreground" key={e.id || i}>
                        {e.exercise_name || `Exercício ${i + 1}`} · {e.sets}{" "}
                        séries · {e.reps_range} · descanso{" "}
                        {e.rest_seconds ?? 60}s
                      </p>
                    ))
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      A prescrição original continua vigente; ainda não houve
                      ajuste aplicado.
                    </p>
                  )}
                  <button
                    type="button"
                    className={mutedBtn}
                    onClick={() => setOriginal(null)}
                  >
                    Fechar
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <h3 className="text-xl font-semibold tracking-tight">
                  Seu treino começa em você.
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Cinco sinais. Uma leitura da sua sessão.
                </p>
              </div>
              <div
                className="grid grid-cols-5 gap-1.5"
                aria-label="Sinais do check-in"
              >
                {[
                  ["🌙", "Sono", "hsl(var(--nine-pro-purple))"],
                  ["⚡", "Energia", "hsl(var(--primary))"],
                  ["🙂", "Humor", "hsl(var(--neon-green))"],
                  ["🫶", "Corpo", "hsl(var(--destructive))"],
                  ["🔥", "Motivação", "hsl(var(--primary))"],
                ].map(([emoji, label, color]) => (
                  <div
                    key={label}
                    className="relative overflow-hidden rounded-xl border border-white/10 bg-background/40 px-1 pb-3 pt-4 text-center"
                  >
                    <span
                      className="absolute inset-x-2 top-0 h-0.5 -skew-x-12"
                      style={{ background: color }}
                    />
                    <span aria-hidden="true" className="block text-xl">
                      {emoji}
                    </span>
                    <span className="mt-2 block text-[10px] text-muted-foreground">
                      {label}
                    </span>
                  </div>
                ))}
              </div>
              {!coach && (
                <>
                  <button
                    type="button"
                    className={`${primaryBtn} inline-flex items-center justify-center gap-2 sm:w-auto`}
                    onClick={() => setCheckinOpen(true)}
                  >
                    Fazer meu check-in{" "}
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </button>
                  <p className="text-xs text-muted-foreground">
                    Responda aqui. Confira a decisão da Sync neste card.
                  </p>
                  <Dialog open={checkinOpen} onOpenChange={setCheckinOpen}>
                    <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl p-4 sm:p-6">
                      <DialogTitle>Como você chega ao treino?</DialogTitle>
                      <DialogDescription>
                        Responda com o que sente hoje.
                      </DialogDescription>
                      <Suspense
                        fallback={<p role="status">Abrindo seu check-in…</p>}
                      >
                        <InlineCheckin
                          showReadiness={false}
                          onComplete={() => {
                            setCheckinOpen(false);
                            setBusy(true);
                            setError("");
                            void refreshReadiness(athleteId)
                              .then(() => query.refetch())
                              .then((result) => {
                                if (result.error) throw result.error;
                                window.dispatchEvent(
                                  new Event("9fit:workout-updated")
                                );
                              })
                              .catch(() =>
                                setError(
                                  "Check-in salvo. Não foi possível atualizar a decisão. Toque em Atualizar para tentar novamente."
                                )
                              )
                              .finally(() => setBusy(false));
                          }}
                        />
                      </Suspense>
                    </DialogContent>
                  </Dialog>
                </>
              )}
            </div>
          )}
        </>
      )}
      <details className="space-y-2 border-t border-white/[0.06] pt-3">
        <summary className="min-h-11 cursor-pointer text-xs text-muted-foreground">
          Preferências e ficha de recuperação
        </summary>{" "}
        {!coach && state?.preferences?.enabled && (
          <button
            type="button"
            className={mutedBtn}
            disabled={busy}
            onClick={() =>
              void action(() =>
                readinessRpc("fn_set_readiness_preferences", {
                  p_enabled: false,
                })
              )
            }
          >
            Pausar personalização da Sync
          </button>
        )}
        <p className="text-[11px] text-muted-foreground">
          {state?.rollout?.observing
            ? `Observação inicial até ${new Date(
                state.rollout.apply_after
              ).toLocaleDateString(
                "pt-BR"
              )}. As decisões ficam registradas sem alterar a prescrição.`
            : "A Sync respeita seu professor: sessões já iniciadas e treinos protegidos não recebem alterações."}
        </p>
        {state?.preferences?.pdi_confirmed_at ? (
          <p className="text-[11px] text-muted-foreground">
            Ficha de recuperação · confirmada em{" "}
            {new Date(state.preferences.pdi_confirmed_at).toLocaleDateString(
              "pt-BR"
            )}
            .
          </p>
        ) : (
          <button
            type="button"
            disabled={busy}
            className={ghostBtn}
            onClick={() =>
              coach
                ? void action(() =>
                    readinessRpc("fn_confirm_readiness_pdi", {
                      p_athlete_id: athleteId,
                    })
                  )
                : setReviewPdi(true)
            }
          >
            {coach
              ? "Confirmar a ficha de recuperação deste aluno"
              : "Revisar e confirmar minha ficha de recuperação"}
          </button>
        )}
      </details>
      {!coach && (
        <PDIWizard
          open={reviewPdi}
          onClose={() => setReviewPdi(false)}
          onComplete={() => {
            setReviewPdi(false);
            void action(() =>
              readinessRpc("fn_confirm_readiness_pdi", {
                p_athlete_id: athleteId,
              })
            );
          }}
        />
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
