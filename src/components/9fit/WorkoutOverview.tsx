import { isExecutableTraining } from '@/lib/executableTraining';
import { durationLabel, frequencyLabel, startState, weekdayKeyOf } from '@/lib/todayPrescription';
import { businessDate } from '@/services/dailyContextRules';
import { useState, useMemo } from "react";
import { formatWorkoutDose, normalizeExerciseDisplayName, exerciseDisplayNotes } from '@/lib/workoutDose';
import { 
  ArrowLeft, Play, Clock, Target, Dumbbell, Zap, FileText, Globe, Code2, Video
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface WorkoutExercise {
  exercise_id?: string;
  name?: string;
  sets?: number | string;
  reps?: number | string;
  notes?: string;
  rest_seconds?: number;
  gif_url?: string | null;
  external_video_id?: string | null;
  training_day?: string;
  override_locked?: boolean;
}

interface WorkoutProtocol {
  objective?: string;
  method?: string;
  weekly_frequency?: number | string;
  observations?: string;
}

interface WorkoutTrainingData {
  exercises?: WorkoutExercise[];
  exercise_count?: number;
  estimated_duration?: number | string;
  requested_duration_min?: number | string;
  xp_reward?: number | string;
  protocol?: WorkoutProtocol;
  source?: string;
}

interface TrainingAssignment {
  id: string;
  training_name: string;
  training_description?: string;
  start_date: string;
  end_date?: string;
  is_active: boolean;
  training_type?: string;
  html_file_url?: string;
  training_data?: WorkoutTrainingData;
}

interface WorkoutOverviewProps {
  training: TrainingAssignment;
  onBack: () => void;
  onStart: () => void;
}

const WEEKDAYS = [
  { key: "segunda", label: "Seg", jsDay: 1 },
  { key: "terca", label: "Ter", jsDay: 2 },
  { key: "quarta", label: "Qua", jsDay: 3 },
  { key: "quinta", label: "Qui", jsDay: 4 },
  { key: "sexta", label: "Sex", jsDay: 5 },
  { key: "sabado", label: "Sáb", jsDay: 6 },
  { key: "domingo", label: "Dom", jsDay: 0 },
];

// Estimativa honesta quando a prescrição não traz duração: ~40 s por série + descanso + 3 min de preparo.
function estimateMinutes(exercises: WorkoutExercise[]): number | null {
  if (!exercises.length) return null;
  const seconds = exercises.reduce((sum, ex) => {
    const sets = Math.max(1, Number(ex.sets) || 3);
    const rest = Number(ex.rest_seconds) || 60;
    return sum + sets * 40 + (sets - 1) * rest + 30;
  }, 0);
  return Math.max(5, Math.round(seconds / 60) + 3);
}

export function WorkoutOverview({ training, onBack, onStart }: WorkoutOverviewProps) {
  const trainingData = training.training_data;
  const exercises = useMemo(() => trainingData?.exercises ?? [], [trainingData]);
  const exerciseCount = exercises.length || training.training_data?.exercise_count || 0;
  // 1.7: declarado (requested) e estimado são fontes diferentes — nunca fundir num número só.
  const durationText = durationLabel({ requestedMin: training.training_data?.requested_duration_min, estimatedMin: training.training_data?.estimated_duration ?? estimateMinutes(exercises) });
  const frequencyText = frequencyLabel(training.training_data?.protocol?.weekly_frequency, exercises);
  const start = startState({ exercises, todayKey: weekdayKeyOf(businessDate()), executable: isExecutableTraining(training) });
  const protocol = training.training_data?.protocol;
  const xpReward = training.training_data?.xp_reward ?? null;

  const todayKey = WEEKDAYS.find(w => w.jsDay === new Date().getDay())?.key || "segunda";
  const [activeDay, setActiveDay] = useState<string>(todayKey);

  // Só divide por dia da semana quando a prescrição realmente traz training_day.
  // Treino de um dia só (sessão do dia, treino rápido, NINE/LIMA) aparece como lista única,
  // em vez de cair na "segunda" e mostrar "dia de descanso" no resto da semana.
  const hasWeekdaySplit = useMemo(() => exercises.some((ex) => !!ex.training_day), [exercises]);

  const byDay = useMemo(() => {
    const map: Record<string, WorkoutExercise[]> = {};
    WEEKDAYS.forEach(d => map[d.key] = []);
    exercises.forEach((ex) => {
      const day = ex.training_day || "segunda";
      if (!map[day]) map[day] = [];
      map[day].push(ex);
    });
    return map;
  }, [exercises]);

  const getTypeIcon = () => {
    if (training.training_type === 'link') return <Globe className="w-5 h-5 text-primary" />;
    if (training.training_type === 'html') {
      if (training.training_data?.source === 'html_code_paste') return <Code2 className="w-5 h-5 text-primary" />;
      return <FileText className="w-5 h-5 text-primary" />;
    }
    return <Dumbbell className="w-5 h-5 text-primary" />;
  };

  const renderExercise = (ex: WorkoutExercise, idx: number) => (
    <div key={ex.exercise_id || idx} className="flex items-center gap-3 p-4 bg-primary/[0.04] rounded-2xl border border-primary/20">
      {ex.gif_url ? (
        <img src={ex.gif_url} alt="" className="w-12 h-12 rounded object-cover flex-shrink-0" />
      ) : (
        <div className="w-12 h-12 bg-muted rounded flex items-center justify-center flex-shrink-0">
          <Dumbbell className="w-5 h-5 text-muted-foreground" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground break-words">{normalizeExerciseDisplayName(ex.name)}</p>
        {exerciseDisplayNotes(ex.notes) && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{exerciseDisplayNotes(ex.notes)}</p>}
        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
          <Badge variant="outline" className="text-[10px] px-1.5 py-0">{ex.sets} × {formatWorkoutDose(ex)}</Badge>
          {ex.rest_seconds && (
            <span className="text-[10px] text-muted-foreground">{ex.rest_seconds}s desc</span>
          )}
          {ex.override_locked && (
            <Badge variant="outline" className="text-[10px] px-1 py-0 bg-primary/10 text-primary border-primary/30">
              Do profissional
            </Badge>
          )}
        </div>
      </div>
      {ex.external_video_id && (
        <Video className="w-4 h-4 text-primary flex-shrink-0" />
      )}
      <span className="text-xs text-muted-foreground font-bold">#{idx + 1}</span>
    </div>
  );

  return (
    <div className="space-y-6 pb-40">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button onClick={onBack} aria-label="Voltar aos treinos" className="w-10 h-10 shrink-0 bg-card border border-primary/30 rounded-xl flex items-center justify-center hover:border-primary/50 transition-colors">
          <ArrowLeft className="w-5 h-5 text-foreground" />
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] text-primary uppercase tracking-widest font-bold">Visão Geral</p>
          <h2 className="text-lg font-black uppercase tracking-tight text-foreground break-words leading-snug">
            {training.training_name}
          </h2>
        </div>
        {getTypeIcon()}
      </div>

      {start.isRestDay ? (
        <p role="status" className="rounded-sm border border-border bg-card p-4 text-sm text-muted-foreground">{start.label}. A prescrição dos outros dias continua abaixo para consulta.</p>
      ) : (
      <Button
        onClick={onStart}
        disabled={!start.canStart}
        className="w-full nine-pro-gradient nine-pro-clip text-primary-foreground font-black uppercase py-6 text-base hover:opacity-90 transition-opacity"
      >
        <Play className="w-5 h-5 mr-2" />
        {start.label}
      </Button>)}

      {/* Protocol Card */}
      {protocol && (
        <div className="bg-gradient-to-br from-primary/10 to-card border border-primary/30 rounded-sm p-4">
          <p className="text-[10px] text-primary uppercase tracking-widest font-bold mb-2">Protocolo</p>
          <div className="grid grid-cols-2 gap-2 mb-2">
            <div>
              <p className="text-[10px] text-muted-foreground">Objetivo</p>
              <p className="text-sm font-bold capitalize">{protocol.objective}</p>
            </div>
            <div>
              <p className="text-[10px] text-muted-foreground">Método</p>
              <p className="text-sm font-bold capitalize">{protocol.method}</p>
            </div>
            <div>
              <p className="text-[10px] text-muted-foreground">Frequência</p>
              <p className="text-sm font-bold">{frequencyText ?? "Não informada"}</p>
            </div>
          </div>
          {protocol.observations && (
            <p className="text-xs text-muted-foreground italic mt-2 border-t border-border/50 pt-2">{protocol.observations}</p>
          )}
        </div>
      )}

      {/* Training Info Card */}
      <div className="bg-gradient-to-br from-card to-muted border border-border rounded-sm p-5">
        {training.training_description && (
          <p className="text-sm text-muted-foreground mb-4">{training.training_description}</p>
        )}

        <div className="grid grid-cols-3 gap-3 mb-4">
          <div className="bg-background/50 rounded-sm p-3 text-center">
            <Target className="w-4 h-4 text-primary mx-auto mb-1" />
            <p className="text-xs text-muted-foreground">Exercícios</p>
            <p className="text-lg font-black text-foreground">{exerciseCount || "—"}</p>
          </div>
          <div className="bg-background/50 rounded-sm p-3 text-center">
            <Clock className="w-4 h-4 text-primary mx-auto mb-1" />
            <p className="text-xs text-muted-foreground">Duração</p>
            <p className="text-sm font-black text-foreground">{durationText ?? "Não informado"}</p>
          </div>
          <div className="bg-background/50 rounded-sm p-3 text-center">
            <Zap className="w-4 h-4 text-primary mx-auto mb-1" />
            <p className="text-xs text-muted-foreground">XP</p>
            <p className="text-lg font-black text-foreground">{xpReward ? `Até +${xpReward}` : "Após concluir"}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <span>Prescrição vigente desde {new Date(`${training.start_date.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR")}</span>
          {training.end_date
            ? <span>{training.end_date.slice(0, 10) < businessDate() ? 'Prescrição encerrada em' : 'Prescrição até'} {new Date(`${training.end_date.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR")}{training.end_date.slice(0, 10) < businessDate() ? ' · peça a renovação ao seu professor' : ''}</span>
            : <span>Sem data de fim registrada</span>}
          <span>A semana do plano fica no Planejamento.</span>
        </div>
      </div>

      {/* Treino de um dia: lista única */}
      {exercises.length > 0 && !hasWeekdaySplit && (
        <div className="bg-card border border-border rounded-sm p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground mb-3 flex items-center gap-2">
            <Dumbbell className="w-4 h-4 text-primary" />
            Exercícios do treino
          </h3>
          <div className="space-y-2">
            {exercises.map((ex, idx) => renderExercise(ex, idx))}
          </div>
        </div>
      )}

      {/* Protocolo semanal: exercícios por dia da semana */}
      {exercises.length > 0 && hasWeekdaySplit && (
        <div className="bg-card border border-border rounded-sm p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground mb-3 flex items-center gap-2">
            <Dumbbell className="w-4 h-4 text-primary" />
            Conteúdo por Dia
          </h3>

          <Tabs value={activeDay} onValueChange={setActiveDay}>
            <TabsList className="grid grid-cols-7 w-full h-auto">
              {WEEKDAYS.map(d => {
                const dayExercises = byDay[d.key] || [];
                const isToday = d.key === todayKey;
                return (
                  <TabsTrigger
                    key={d.key}
                    value={d.key}
                    className={`flex flex-col py-2 px-1 ${isToday ? "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground" : ""}`}
                  >
                    <span className="text-[10px] font-bold">{d.label}</span>
                    {dayExercises.length > 0 ? (
                      <span className="text-[9px] mt-0.5">{dayExercises.length}</span>
                    ) : (
                      <span className="text-[9px] mt-0.5 opacity-50">—</span>
                    )}
                  </TabsTrigger>
                );
              })}
            </TabsList>

            {WEEKDAYS.map(d => {
              const dayExercises = byDay[d.key] || [];
              return (
                <TabsContent key={d.key} value={d.key} className="space-y-2 mt-3">
                  {dayExercises.length === 0 ? (
                    <div className="text-center py-6 text-muted-foreground">
                      <p className="text-xs uppercase tracking-wider font-bold">Dia de descanso</p>
                      <p className="text-[10px] mt-1">Nenhum exercício para {d.label}</p>
                    </div>
                  ) : (
                    dayExercises.map((ex, idx) => renderExercise(ex, idx))
                  )}
                </TabsContent>
              );
            })}
          </Tabs>
        </div>
      )}

      {exercises.length === 0 && (
        <div className="bg-card border border-border rounded-sm p-4">
          <p className="text-sm text-muted-foreground">
            {training.training_type === 'link'
              ? "Este treino será aberto em um link externo."
              : training.training_type === 'html'
                ? "O treino será exibido no visualizador interativo."
                : "Treino estruturado sem exercícios cadastrados."
            }
          </p>
        </div>
      )}

      {/* Start Button: sem CTA em dia de descanso; pb-40 no container evita cobrir o último exercício */}
      {!start.isRestDay && (
      <Button
        onClick={onStart}
        disabled={!start.canStart}
        className="sticky bottom-[calc(6rem+env(safe-area-inset-bottom))] z-30 w-full nine-pro-gradient nine-pro-clip text-primary-foreground font-black uppercase py-6 text-base hover:opacity-90 transition-opacity"
      >
        <Play className="w-5 h-5 mr-2" />
        {start.label}
      </Button>)}
    </div>
  );
}
