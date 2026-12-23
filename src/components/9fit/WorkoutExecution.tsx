import { useReadiness } from '@/hooks/useReadiness';
import { WorkoutPhaseGrid } from './WorkoutPhaseGrid';
import { exerciseSessionPhase, phaseExerciseIndexes, SESSION_PHASES, type SessionPhase } from '@/lib/workoutPhases';
import { nextPopulatedSessionPhase, resolveInitialSessionPhase } from '@/lib/sessionPhaseSelection';
import { readinessRpc } from '@/services/readiness';
import { withTimeout } from '@/lib/withTimeout';
import { useState, useEffect, useRef, useCallback } from "react";
import {
  ArrowLeft, Play, Pause, RotateCcw, Plus, Minus,
  ChevronRight, ChevronLeft, Timer, Dumbbell, Zap,
  Loader2, Check, Sparkles, Gauge, Maximize2, Settings2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { WearableConnectBox } from "./WearableConnectBox";
import { PostWorkoutModal } from "./PostWorkoutModal";
import { TrainingAdjustmentBanner } from "./TrainingAdjustmentBanner";
import { FocusMode } from "./FocusMode";
import { triggerPersonalRecordToast } from "./PersonalRecordToast";
import { ExerciseVideoPlayer, getYoutubeEmbedUrl } from "@/components/exercises/ExerciseVideoPlayer";
import { mirrorEvent } from "@/services/intelligenceHub.service";
import { supabase } from "@/integrations/supabase/client";
import { useRealtimeTable } from "@/hooks/useRealtimeTable";
import { toast } from "sonner";
import type { WorkoutExecutionStatus } from "@/types/training";
import { useWorkoutAssistance } from '@/hooks/useWorkoutAssistance';
import { WorkoutRonAssistance } from './WorkoutRonAssistance';
import { businessDate } from '@/services/dailyContextRules';
import { formatWorkoutDose, estimateWorkoutMinutes, normalizeExerciseDisplayName, localizeExerciseNote } from '@/lib/workoutDose';
import { appUpdate } from '@/lib/appUpdate';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {useAuth} from '@/contexts/AuthContext';
import {cacheWorkout,queueWorkout,readWorkoutOffline,resumableWorkout,clearWorkoutSnapshot} from '@/lib/workoutOffline';
import {syncWorkoutOffline} from '@/services/workoutOfflineSync';


interface WorkoutExercise {
  exercise_id?: string;
  name?: string;
  sets?: number;
  reps?: string | number;
  rest_seconds?: number;
  tempo?: string;
  target_muscles?: string[];
  notes?: string;
  video_url?: string;
  gif_url?: string;
  training_day?: string;
  override_locked?: boolean;
  [key: string]: unknown;
}

interface TrainingData { exercises?: WorkoutExercise[]; segments?: Array<{ label?: string; distance_m?: number; duration_seconds?: number; heart_rate_zone?: string; target_pace_seconds_per_km?: number; target_speed_kmh?: number }> }
interface PrescricaoExercise {
  id?: string;
  nome?: string;
  series?: number;
  reps?: string | number;
  descanso?: string | number;
  cadencia?: string;
  grupo_muscular?: string;
  nota_tecnica?: string;
}
interface PrescricaoResult { treino?: Record<string, PrescricaoExercise[]>; }
interface DailyOverride {
  exercises?: WorkoutExercise[];
  intensity_pct?: number;
  fatigue_adjustment?: number;
}

interface TrainingAssignment {
  id: string;
  daily_workout_id?: string;
  training_name: string;
  training_description?: string;
  start_date: string;
  end_date?: string;
  is_active: boolean;
  training_type?: string;
  html_file_url?: string;
  training_data?: TrainingData;
  execution_id?: string;
}

interface WorkoutExecutionProps {
  initialPhase?: SessionPhase;
  training: TrainingAssignment;
  athleteId: string;
  onFinish: () => void;
  onBack: () => void;
}

// FIX SISTEMA (guided player como destino padrão): converte o retorno de
// prescrever_treino (blocos reset/neural/integracao/bloco9) no mesmo shape
// de exercises[] que o componente já consome quando training_type='structured'.
function flattenPrescricao(resultado: PrescricaoResult): WorkoutExercise[] {
  const t = resultado?.treino;
  if (!t) return [];
  const blocos = ['neural', 'integracao', 'bloco9', 'reset'];
  const out: WorkoutExercise[] = [];
  for (const bloco of blocos) {
    const lista = Array.isArray(t[bloco]) ? t[bloco] : [];
    for (const ex of lista) {
      out.push({
        exercise_id: ex.id,
        name: ex.nome,
        sets: ex.series,
        reps: ex.reps,
        rest_seconds: ex.descanso ? parseInt(String(ex.descanso).replace(/\D/g, ''), 10) || undefined : undefined,
        tempo: ex.cadencia,
        target_muscles: ex.grupo_muscular ? [ex.grupo_muscular] : undefined,
        notes: ex.nota_tecnica,
        _bloco: bloco,
      });
    }
  }
  return out;
}

function injectMobileViewport(html: string): string {
  const viewportTag = '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">';
  const mobileStyles = `<style>
    * { box-sizing: border-box; }
    body { max-width: 100vw !important; overflow-x: hidden !important; margin: 0; padding: 8px; }
    table { width: 100% !important; max-width: 100vw !important; table-layout: fixed !important; font-size: 12px !important; }
    td, th { word-wrap: break-word !important; overflow-wrap: break-word !important; padding: 4px !important; }
    img { max-width: 100% !important; height: auto !important; }
  </style>`;

  if (html.includes('<head>')) {
    return html.replace('<head>', `<head>${viewportTag}${mobileStyles}`);
  } else if (html.includes('<html')) {
    return html.replace(/<html([^>]*)>/i, `<html$1><head>${viewportTag}${mobileStyles}</head>`);
  }
  return `<!DOCTYPE html><html><head>${viewportTag}${mobileStyles}</head><body>${html}</body></html>`;
}

const WEEKDAY_KEYS = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];

export function WorkoutExecution({ training, athleteId, onFinish, onBack, initialPhase = 'preparation' }: WorkoutExecutionProps) {
  const {user}=useAuth();
  const [updateReady, setUpdateReady] = useState(false);
  useEffect(() => {
    if (training.training_type === 'link') return;
    const onDeferred = () => setUpdateReady(true);
    window.addEventListener('9fit:update-deferred', onDeferred);
    if (appUpdate.isPending()) setUpdateReady(true);
    const release = appUpdate.hold();
    return () => { window.removeEventListener('9fit:update-deferred', onDeferred); release(); };
  }, [training.training_type]);
  const [resolvedDailyId,setResolvedDailyId]=useState<string|undefined>();
  const sessionWorkoutId=training.daily_workout_id||resolvedDailyId;
  const {level:assistanceLevel,setLevel:setAssistanceLevel}=useWorkoutAssistance(athleteId);
  const readiness=useReadiness(athleteId);
  const [safetyPaused,setSafetyPaused]=useState(false);
  useEffect(()=>{
    let active=true;
    const refresh=()=>void readinessRpc('fn_get_training_guard',{p_athlete_id:athleteId}).then(guard=>{if(active&&guard?.blocked)setSafetyPaused(true);}).catch(()=>{});
    window.addEventListener('9fit:sync_updated',refresh);window.addEventListener('focus',refresh);
    return()=>{active=false;window.removeEventListener('9fit:sync_updated',refresh);window.removeEventListener('focus',refresh);};
  },[athleteId]);
  const painSaving=useRef(false);
  const [actualRepsByExercise,setActualRepsByExercise]=useState<Record<number,number>>({});
  const [cardioMinutes,setCardioMinutes]=useState("");
  const [cardioMeters,setCardioMeters]=useState("");
  // Live training data + realtime patches from daily_workouts.changes_json
  const [liveTraining, setLiveTraining] = useState<TrainingAssignment>(training);
  const [dailyOverride, setDailyOverride] = useState<DailyOverride | null>(null);
  const [showAdjustment, setShowAdjustment] = useState(false);

  const businessToday = new Date(`${businessDate()}T12:00:00`);
  const todayKey = WEEKDAY_KEYS[businessToday.getDay()];
  const todayISO = businessDate();

  // Apply daily override (from ajuste-treino) on top of base exercises
  const baseExercises = liveTraining.training_data?.exercises || [];
  const todayBase = baseExercises.filter((e) => e.training_day === todayKey);
  const baseList = todayBase.length > 0 ? todayBase : baseExercises;

  // FIX SISTEMA: exercícios resolvidos dinamicamente via prescrever_treino
  // quando a atribuição não trouxe training_data.exercises pronto (cobre
  // 'periodization' e 'html' — qualquer origem sem estrutura estática).
  //
  // BUGFIX (race condition): resolvingPlayer começa TRUE sempre que a
  // resolução via prescrever_treino é possível — antes começava false, o que
  // deixava uma janela no primeiro render onde isStructured=false E
  // stillResolving=false ao mesmo tempo. Nessa janela o fetch do HTML legado
  // (mais rápido, é só um GET de storage) populava htmlContent primeiro, e o
  // iframe antigo aparecia no lugar do player guiado mesmo quando a
  // resolução ia funcionar — era exatamente o "abriu e não teve player".
  const hasStaticExercisesInit = baseExercises.length > 0;
  const [resolvedExercises, setResolvedExercises] = useState<WorkoutExercise[] | null>(null);
  const [resolvingPlayer, setResolvingPlayer] = useState(
    liveTraining.training_type !== 'link' && !hasStaticExercisesInit,
  );
  const [resolveFailed, setResolveFailed] = useState(false);

  useEffect(() => {
    let cancelled=false;const controller=new AbortController();
    setResolvedExercises(null);setResolvedDailyId(undefined);setResolveFailed(false);
    const hasStaticExercises=baseExercises.length>0;
    if(liveTraining.training_type==='link'||hasStaticExercises||!athleteId){setResolvingPlayer(false);return;}
    setResolvingPlayer(true);
    void (async()=>{
      try{
        const {data,error}=await withTimeout<{data:any;error:any}>((supabase as any).rpc('prescrever_treino',{
          p_aluno_id:athleteId,p_data:businessDate(),
        }).abortSignal(controller.signal));
        if(cancelled)return;
        if(error||!data?.sucesso||!data?.daily_workout_id){setResolveFailed(true);return;}
        const flat=flattenPrescricao(data as PrescricaoResult);
        if(!flat.length){setResolveFailed(true);return;}
        setResolvedExercises(flat);setResolvedDailyId(data.daily_workout_id);
      }catch{if(!cancelled)setResolveFailed(true);}
      finally{if(!cancelled)setResolvingPlayer(false);}
    })();
    return()=>{cancelled=true;controller.abort();};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[liveTraining.id,athleteId]);

  const exercises = (() => {
    const source = baseList.length > 0 ? baseList : (resolvedExercises || []);
    if (!dailyOverride) return source;
    // Support two formats: full replacement or per-exercise patch
    if (Array.isArray(dailyOverride.exercises)) return dailyOverride.exercises.map((item, index) => ({
      ...source[index],
      ...item,
      name: String(item.name || item.exercise_name || source.find(e=>e.exercise_id===item.exercise_id)?.name || 'Exercício'),
      reps: String(item.reps ?? item.reps_range ?? ''),
    }));
    if (dailyOverride.intensity_pct || dailyOverride.fatigue_adjustment) {
      const factor = (dailyOverride.intensity_pct ?? 100) / 100;
      return source.map((e) => ({
        ...e,
        sets: Math.max(1, Math.round((e.sets || 3) + (dailyOverride.fatigue_adjustment ?? 0))),
        _adjusted: true,
        _intensity: dailyOverride.intensity_pct,
      }));
    }
    return source;
  })();

  // FIX SISTEMA: o player guiado agora é o destino padrão — só cai no
  // conteúdo html legado quando não há NENHUMA forma de resolver exercícios
  // (nem training_data estático, nem prescrever_treino, e a tentativa já terminou).
  const isStructured = exercises.length > 0;
  const stillResolving = resolvingPlayer && baseList.length === 0;

  // Current exercise index (for structured workouts)
  const [currentIdx, setCurrentIdx] = useState(0);
  const [phase, setPhase] = useState<SessionPhase>(initialPhase);
  const visibleIndexes = phaseExerciseIndexes(exercises, phase);
  const currentExercise = visibleIndexes.includes(currentIdx) ? exercises[currentIdx] : undefined;
  const previousIndex = visibleIndexes.filter(index => index < currentIdx).at(-1);
  const followingIndex = visibleIndexes.find(index => index > currentIdx);
  const visiblePosition = visibleIndexes.indexOf(currentIdx);
  // Keep the canonical exercise order: saved sets and offline operations use these indexes.
  const manualPhaseRef = useRef(false);
  const changePhase = (next: SessionPhase) => {
    manualPhaseRef.current = true;
    setPhase(next);
    const indexes = phaseExerciseIndexes(exercises, next);
    const first = indexes.find(index => Array.from({length: exercises[index].sets || 0}, (_, set) => completedSets[String(index)]?.[set] === true).some(done => !done)) ?? indexes[0];
    if (first !== undefined) setCurrentIdx(first);
    setFocusModeOpen(false);
    setShowVideo(false);
  };
  // 4.5: prescrição só com Treino não abre na Preparação vazia. Só corrige a
  // abertura (initialPhase/fase salva); toque explícito numa fase vazia fica.
  useEffect(() => {
    if (manualPhaseRef.current || !exercises.length) return;
    const resolved = resolveInitialSessionPhase(exercises, phase);
    if (resolved !== phase) {
      setPhase(resolved);
      const first = phaseExerciseIndexes(exercises, resolved)[0];
      if (first !== undefined) setCurrentIdx(first);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercises.length, phase]);

  // Load initial override + subscribe to realtime changes on daily_workouts
  const refreshDaily = useCallback(async () => {
    if(!sessionWorkoutId){setDailyOverride(null);return;}
    const {data,error}=await supabase.from('daily_workouts').select('changes_json,override_locked,updated_at')
      .eq('id',sessionWorkoutId).eq('athlete_id',athleteId).maybeSingle();
    if(!error)setDailyOverride(data?.changes_json as DailyOverride || null);
  },[athleteId,sessionWorkoutId]);
  useEffect(()=>{void refreshDaily();},[refreshDaily]);
  useRealtimeTable(
    {table:'daily_workouts',filter:`athlete_id=eq.${athleteId}`,enabled:!!athleteId&&!!sessionWorkoutId},
    (payload:{new?:Record<string,unknown>})=>{
      const row=payload.new;
      if(row?.id===sessionWorkoutId&&row.changes_json){setDailyOverride(row.changes_json as DailyOverride);}
    },
  );

  // Refresh training assignment (professor can edit on the fly)
  useRealtimeTable(
    { table: "student_training_assignments", filter: `id=eq.${training.id}`, enabled: !!training.id },
    async () => {
      const { data } = await supabase
        .from("student_training_assignments")
        .select("*")
        .eq("id", training.id)
        .maybeSingle();
      if (data) {
        setLiveTraining(data as unknown as TrainingAssignment);
        toast.info("Treino atualizado pelo seu professor");
      }
    },
  );

  // Timer state
  const [timerSeconds, setTimerSeconds] = useState(60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerInitial, setTimerInitial] = useState(60);
  const saveLock = useRef(false);
  const timerDeadline = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Workout timer
  const [workoutSeconds, setWorkoutSeconds] = useState(0);
  const workoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Weight tracking per exercise
  const [weights, setWeights] = useState<Record<number, number>>({});
  const [completedSets, setCompletedSets] = useState<Record<string, boolean[]>>({});
  useEffect(() => {
    // Initial prescription and live updates may load after the shell.
    if (visibleIndexes.length && !visibleIndexes.includes(currentIdx)) setCurrentIdx(visibleIndexes.find(index => Array.from({length: exercises[index].sets || 0}, (_, set) => completedSets[String(index)]?.[set] === true).some(done => !done)) ?? visibleIndexes[0]);
  }, [exercises, visibleIndexes, currentIdx, completedSets]);
  const [executionId, setExecutionId] = useState<string | null>(null);
  const [phaseReady, setPhaseReady] = useState('');
  const phaseStorageKey = user && executionId ? `9fit:session-phase:${user.id}:${athleteId}:${executionId}` : '';
  useEffect(() => {
    if (!phaseStorageKey) return;
    try {
      const saved = localStorage.getItem(phaseStorageKey);
      if (SESSION_PHASES.some(item => item.key === saved)) setPhase(saved as SessionPhase);
    } catch { /* Navigation still works if local storage is unavailable. */ }
    setPhaseReady(phaseStorageKey);
  }, [phaseStorageKey]);
  useEffect(() => {
    if (!phaseStorageKey || phaseReady !== phaseStorageKey) return;
    try { localStorage.setItem(phaseStorageKey, phase); } catch { /* Sets retain canonical persistence. */ }
  }, [phase, phaseReady, phaseStorageKey]);
  const [persisting, setPersisting] = useState(false);
  const [executionError, setExecutionError] = useState<string | null>(null);
  const [executionAttempt, setExecutionAttempt] = useState(0);
  const [executionStatus, setExecutionStatus] = useState<WorkoutExecutionStatus>('in_progress');
  const [focusModeOpen, setFocusModeOpen] = useState(false);
  const [knownRecords, setKnownRecords] = useState<Record<string, number>>({});

  // Carga inicial dos recordes pessoais do aluno para detecção instantânea de PRs
  useEffect(() => {
    if (!athleteId) return;
    (async () => {
      try {
        const { data } = await supabase
          .from("personal_records")
          .select("exercicio, valor, unidade")
          .or(`athlete_id.eq.${athleteId},aluno_id.eq.${athleteId}`);
        if (data && Array.isArray(data)) {
          const map: Record<string, number> = {};
          for (const row of data) {
            if (row.exercicio && typeof row.valor === "number") {
              const k = row.exercicio.trim().toLowerCase();
              if (!map[k] || row.valor > map[k]) {
                map[k] = row.valor;
              }
            }
          }
          setKnownRecords(map);
        }
      } catch (e) {
        console.warn("[WorkoutExecution] Falha ao recuperar recordes pessoais:", e);
      }
    })();
  }, [athleteId]);

  useEffect(() => {
    if(resolvingPlayer && !sessionWorkoutId)return;
    if(!navigator.onLine&&user){
      const cached=resumableWorkout(user.id);
      if(cached&&cached.athleteId===athleteId&&(cached.training.id===training.id||cached.executionId===training.execution_id)){
        setLiveTraining(cached.training as unknown as TrainingAssignment);setCompletedSets(cached.completedSets);setWeights(cached.weights);setActualRepsByExercise(cached.reps);setCurrentIdx(cached.currentIdx);setWorkoutSeconds(cached.seconds);setSafetyPaused(cached.safetyPaused);setExecutionId(cached.executionId);setExecutionStatus('in_progress');setExecutionError(null);return;
      }
      setExecutionError('Inicie este treino com internet para poder retomá-lo sem sinal.');return;
    }
    let cancelled = false;
    (async () => {
      if(user&&readWorkoutOffline(user.id).operations.length)await syncWorkoutOffline(user.id);
      const guard=await readinessRpc('fn_get_training_guard',{p_athlete_id:athleteId});
      if(cancelled)return;
      if(guard?.blocked){setSafetyPaused(true);setExecutionError('Seu relato de hoje indica um sinal de alerta. Interrompa o treino e procure atendimento. Em uma emergência, acione o SAMU 192.');return;}
      if (sessionWorkoutId) {
        const adjustment=await readinessRpc('fn_apply_readiness_to_workout',{p_daily_workout_id:sessionWorkoutId});
        const {data:doses,error:doseError}=await withTimeout(supabase.from('workout_exercises').select('exercise_id,exercise_name,exercise_order,sets,reps_range,rest_seconds,tempo,notes,observations,exercises(name,video_url,gif_url)').eq('daily_workout_id',sessionWorkoutId).order('exercise_order'));
        if(cancelled)return;
        if(doseError){setExecutionError('Não foi possível confirmar as doses do treino.');return;}
        if(doses?.length){
          const exercises=doses.map((e:any)=>({exercise_id:e.exercise_id,name:e.exercise_name||e.exercises?.name,sets:e.sets,reps:e.reps_range,rest_seconds:e.rest_seconds,tempo:e.tempo,notes:e.observations?.notes||e.notes,session_phase:exerciseSessionPhase(e),video_url:e.exercises?.video_url,gif_url:e.exercises?.gif_url}));
          setLiveTraining(current=>({...current,training_data:{...current.training_data,exercises,estimated_duration:estimateWorkoutMinutes(exercises,3+(adjustment?.status==='applied'?Number(adjustment.warmup_add_min)||0:0))}}));
        }
        window.dispatchEvent(new Event('9fit:readiness-updated'));
        const { data: prescription, error: validationError } = await (supabase as any).from('daily_workouts').select('prescription_issue').eq('id', sessionWorkoutId).eq('athlete_id', athleteId).single();
        if (cancelled) return;
        if (validationError || !prescription) { setExecutionError('Não foi possível validar esta prescrição.'); return; }
        if (prescription.prescription_issue) { setExecutionError('Esta sessão foi suspensa por inconsistência na prescrição. Consulte o protocolo do coach.'); return; }
      }
      if (training.execution_id) {
        const {data:owned,error:ownedError}=await supabase.from("workout_executions").select("id,status,notes").eq("id",training.execution_id).eq("athlete_id",athleteId).single();
        if(cancelled)return;
        if(ownedError||!owned||owned.status!=="in_progress"){setExecutionError("Esta execução não está disponível para retomada.");return;}
        setSafetyPaused(!!owned.notes?.includes("[pain_review_pending]"));

        setExecutionStatus('in_progress');
        const { data: savedSets, error: setsError } = await supabase.from("workout_exercise_sets")
          .select("exercise_order, set_number, completed, actual_weight, actual_reps")
          .eq("execution_id", training.execution_id);
        if(cancelled)return;
        if(setsError){setExecutionError("Não foi possível recuperar suas séries salvas.");return;}
        const restored: Record<string, boolean[]> = {};
        const restoredWeights: Record<number, number> = {};
        const restoredReps: Record<number,number> = {};
        for (const row of savedSets ?? []) {
          const exerciseOrder = Number(row.exercise_order); const setNumber = Number(row.set_number);
          const list = restored[String(exerciseOrder)] ?? []; list[Math.max(0, setNumber - 1)] = row.completed === true; restored[String(exerciseOrder)] = list;
          if (row.actual_weight !== null) restoredWeights[exerciseOrder] = Number(row.actual_weight);
          if(row.actual_reps!==null)restoredReps[exerciseOrder]=Number(row.actual_reps);
        }
        setCompletedSets(restored);
        setCurrentIdx(Math.max(0,exercises.findIndex((exercise,idx)=>Array.from({length:exercise.sets||3},(_,i)=>restored[String(idx)]?.[i]===true).some(done=>!done)))); setWeights(restoredWeights);setActualRepsByExercise(restoredReps);setExecutionId(training.execution_id); return;
      }
      // Reidrata uma execução aberta após reload antes de criar outra.
      // Para a entrada Semana/diária, a chave é atleta + data; para atribuição,
      // a chave é assignment_id. Isso evita perder o treino em andamento.
      let existingQuery = supabase
        .from("workout_executions")
        .select("id,notes")
        .eq("athlete_id", athleteId)
        .in("status", ["in_progress"])
        .order("created_at", { ascending: false })
        .limit(1);

      existingQuery = sessionWorkoutId
        ? existingQuery.eq("daily_workout_id", sessionWorkoutId).is("assignment_id", null)
        : existingQuery.eq("assignment_id", training.id);

      const { data: existing, error: existingError } = await existingQuery.maybeSingle();
      if (existingError) {
        setExecutionError("Não foi possível recuperar a sessão em andamento. Tente novamente.");return;
      }

      const { data, error } = existing?.id
        ? { data: existing.id, error: null }
        : sessionWorkoutId
          ? await supabase.rpc("fn_start_daily_workout_execution", {
              p_daily_workout_id: sessionWorkoutId,
            })
          : await supabase.rpc("fn_start_workout_execution", {
              p_assignment_id: training.id,
            });
      if (cancelled) return;
      if (error || !data) {
        if (error?.message.includes("Retome ou finalize sua sessão em andamento primeiro")) {
          window.dispatchEvent(new Event("9fit:open-workout-conflict"));
          setExecutionError("Já existe um treino em andamento. Volte para retomar ou encerrar a sessão aberta.");
        } else {
          setExecutionError("Não foi possível iniciar uma execução persistente.");
        }
        return;
      }

      const id = String(data);
      const {data:executionInfo,error:infoError}=await supabase.from("workout_executions").select("notes").eq("id",id).eq("athlete_id",athleteId).single();
      if(cancelled)return;if(infoError){setExecutionError("Não foi possível recuperar o estado da execução.");return;}
      setSafetyPaused(!!executionInfo?.notes?.includes("[pain_review_pending]"));

      setExecutionStatus('in_progress');
      const { data: savedSets, error: setsError } = await supabase
        .from("workout_exercise_sets")
        .select("exercise_order, set_number, completed, actual_weight, actual_reps")
        .eq("execution_id", id);
      if(cancelled)return;
        if(setsError){setExecutionError("Não foi possível recuperar suas séries salvas.");return;}

      const restored: Record<string, boolean[]> = {};
      const restoredWeights: Record<number, number> = {};
        const restoredReps: Record<number,number> = {};
      for (const row of savedSets ?? []) {
        const exerciseOrder = Number(row.exercise_order);
        const setNumber = Number(row.set_number);
        const list = restored[String(exerciseOrder)] ?? [];
        list[Math.max(0, setNumber - 1)] = row.completed === true;
        restored[String(exerciseOrder)] = list;
        if (row.actual_weight !== null) restoredWeights[exerciseOrder] = Number(row.actual_weight);
          if(row.actual_reps!==null)restoredReps[exerciseOrder]=Number(row.actual_reps);
      }
      setCompletedSets(restored);
      setCurrentIdx(Math.max(0,exercises.findIndex((exercise,idx)=>Array.from({length:exercise.sets||3},(_,i)=>restored[String(idx)]?.[i]===true).some(done=>!done))));
      setWeights(restoredWeights);setActualRepsByExercise(restoredReps);setExecutionId(id);
    })().catch(()=>{if(!cancelled)setExecutionError('Não foi possível confirmar o treino. Tente novamente.');});

    return () => { cancelled = true; };
  }, [training.id, training.execution_id, sessionWorkoutId, athleteId, todayISO, executionAttempt, resolvingPlayer]);

  useEffect(()=>{
    if(!user||!executionId||executionStatus!=='in_progress'||!exercises.length)return;
    const persist=()=>{
      try{cacheWorkout({userId:user.id,athleteId,executionId,updatedAt:Date.now(),training:{...liveTraining,execution_id:executionId,training_data:{...liveTraining.training_data,exercises}},completedSets,weights,reps:actualRepsByExercise,currentIdx,seconds:workoutSeconds,safetyPaused});}
      catch{if(!navigator.onLine)toast.error('Não há espaço no aparelho para salvar o treino offline.');}
    };
    persist();
  },[user?.id,executionId,executionStatus,liveTraining,exercises,completedSets,weights,actualRepsByExercise,currentIdx,Math.floor(workoutSeconds/10),safetyPaused,athleteId]);

  // HTML content (for html-type trainings) — só carrega quando o player
  // guiado não conseguiu resolver exercícios de nenhuma forma (fallback final)
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [loadingContent, setLoadingContent] = useState(false);

  // PSE Modal
  const [showPSE, setShowPSE] = useState(false);

  // Video modal
  const [showVideo, setShowVideo] = useState(false);
  const restoreFocusAfterVideo = useRef(false);
  const openExecutionVideo = () => {
    restoreFocusAfterVideo.current = focusModeOpen;
    setFocusModeOpen(false);
    setShowVideo(true);
  };

  // Wall-clock elapsed time remains accurate while the browser is backgrounded.
  useEffect(() => {
    if (!executionId || safetyPaused || executionStatus==='completed') return;
    const key='9fit:execution-clock:'+athleteId+':'+executionId;
    let previous={seconds:workoutSeconds,at:Date.now()};
    try {const saved=JSON.parse(sessionStorage.getItem(key)||'null');if(saved&&Number.isFinite(saved.seconds)&&Number.isFinite(saved.at))previous=saved;}catch{}
    const base=Math.max(workoutSeconds,previous.seconds),anchor=Date.now();
    const tick=()=>{const seconds=base+Math.max(0,Math.floor((Date.now()-anchor)/1000));setWorkoutSeconds(seconds);try{sessionStorage.setItem(key,JSON.stringify({seconds,at:Date.now()}));}catch{}};
    tick();workoutTimerRef.current=setInterval(tick,1000);document.addEventListener('visibilitychange',tick);
    return()=>{tick();if(workoutTimerRef.current)clearInterval(workoutTimerRef.current);document.removeEventListener('visibilitychange',tick);};
  },[executionId,safetyPaused,executionStatus,athleteId]);

  // Use a deadline so background throttling does not lengthen the rest.
  useEffect(() => {
    if (!timerRunning || safetyPaused) { timerDeadline.current=null; return; }
    timerDeadline.current=Date.now()+timerSeconds*1000;
    const tick=()=>{const left=Math.max(0,Math.ceil(((timerDeadline.current||Date.now())-Date.now())/1000));setTimerSeconds(left);if(left===0){setTimerRunning(false);toast.success('Descanso concluído. Prepare a próxima série.');}};
    timerRef.current=setInterval(tick,250);document.addEventListener('visibilitychange',tick);
    return()=>{if(timerRef.current)clearInterval(timerRef.current);document.removeEventListener('visibilitychange',tick);};
  },[timerRunning,safetyPaused]);

  // Set rest timer from exercise prescription
  useEffect(() => {
    setTimerRunning(false);
    if (isStructured && currentExercise?.rest_seconds !== undefined) {
      setTimerInitial(currentExercise.rest_seconds);
      setTimerSeconds(currentExercise.rest_seconds);
    }
  }, [currentIdx, currentExercise?.rest_seconds, isStructured]);

  // Load HTML content — só como último recurso, quando não há exercícios
  // estruturados nem estáticos nem resolvidos via prescrever_treino, e a
  // tentativa de resolução já terminou (stillResolving=false).
  useEffect(() => {
    if (!isStructured && !stillResolving && liveTraining.html_file_url && liveTraining.training_type !== 'link') {
      setLoadingContent(true);
      fetch(liveTraining.html_file_url)
        .then(r => r.text())
        .then(text => {
          if (text.startsWith('<html') || text.startsWith('<!DOCTYPE') || text.startsWith('<HTML')) {
            setHtmlContent(text);
          } else {
            setHtmlContent(`<!DOCTYPE html><html><body>${text}</body></html>`);
          }
        })
        .catch(() => setHtmlContent(null))
        .finally(() => setLoadingContent(false));
    }
  }, [liveTraining, isStructured, stillResolving]);

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  };

  const totalSets=exercises.reduce((n,e)=>n+(Number(e.sets)||3),0);
  const doneSets=exercises.reduce((n,e,idx)=>n+Array.from({length:e.sets||3},(_,i)=>completedSets[String(idx)]?.[i]===true).filter(Boolean).length,0);
  const nextSet=Array.from({length:currentExercise?.sets||3},(_,i)=>i).find(i=>!completedSets[String(currentIdx)]?.[i]);
  const currentWeight = weights[currentIdx] ?? 0;
  const setWeight = (v: number) => setWeights(prev => ({ ...prev, [currentIdx]: v }));

  const toggleSet = async (exerciseIdx: number, setIdx: number) => {
    if (safetyPaused) { toast.error("Revise o treino antes de registrar novas séries."); return; }
    if (!executionId || saveLock.current || persisting) {
      toast.error(executionError ?? "Aguarde o treino terminar de carregar.");
      return;
    }

    const key = `${exerciseIdx}`;
    const previous = [...(completedSets[key] || Array(exercises[exerciseIdx]?.sets || 3).fill(false))];
    const next = [...previous];
    next[setIdx] = !next[setIdx];
    setCompletedSets(current => ({ ...current, [key]: next }));
    saveLock.current=true;
    setPersisting(true);

    const exercise = exercises[exerciseIdx] ?? {};
    const exerciseWithRange = exercise as typeof exercise & { reps_range?: string | number | null };
    const plannedReps = exerciseWithRange.reps ?? exerciseWithRange.reps_range ?? "";
    const actualReps=actualRepsByExercise[exerciseIdx];
    if(actualReps!==undefined && (!Number.isInteger(actualReps)||actualReps<1||actualReps>1000)){setCompletedSets(current=>({...current,[key]:previous}));setPersisting(false);saveLock.current=false;toast.error("Revise as repetições realizadas.");return;}
    if(!Number.isFinite(weights[exerciseIdx]??0)||(weights[exerciseIdx]??0)<0){setCompletedSets(current=>({...current,[key]:previous}));setPersisting(false);saveLock.current=false;toast.error("Revise a carga informada.");return;}
    const setParams = {
      p_execution_id: executionId,
      p_exercise_name: String(exercise.name ?? "Exercício"),
      p_exercise_order: exerciseIdx,
      p_set_number: setIdx + 1,
      p_completed: next[setIdx],
      p_actual_reps: actualReps ?? null,
      p_actual_weight: weights[exerciseIdx] ?? null,
      p_planned_reps: String(plannedReps),
      p_rest_seconds: exercise.rest_seconds ?? null,
      p_tempo: exercise.tempo ?? null,
    };
    let error:unknown=null;
    let queued=false;
    try{
      if(!user)throw Error('Entre novamente para salvar as séries.');
      queueWorkout(user.id,{id:`${executionId}:set:${exerciseIdx}:${setIdx}`,rpc:'fn_save_workout_set',params:setParams});
      queued=true;
      if(navigator.onLine)await Promise.race([syncWorkoutOffline(user.id),new Promise<void>(resolve=>setTimeout(resolve,3000))]);
    }catch(cause){error=cause;}
    saveLock.current=false;
    setPersisting(false);

    if (error&&!queued) {
      setCompletedSets(current => ({ ...current, [key]: previous }));
      toast.error("Não foi possível salvar esta série. O registro foi desfeito; tente novamente.");
    } else {
      setExecutionError(null);
      if(next[setIdx] && exercise.rest_seconds){setTimerInitial(exercise.rest_seconds);setTimerSeconds(exercise.rest_seconds);setTimerRunning(true);}

      // Verificação e disparo automático de Recorde Pessoal (PR)
      if (next[setIdx] && user && !readWorkoutOffline(user.id).operations.some(operation=>operation.params.p_execution_id===executionId)) {
        const exName = String(exercise.name ?? "Exercício");
        const exKey = exName.trim().toLowerCase();
        const currentActualWeight = weights[exerciseIdx] ?? 0;
        const previousPr = knownRecords[exKey];

        if (currentActualWeight > 0) {
          if (previousPr !== undefined && currentActualWeight > previousPr) {
            triggerPersonalRecordToast({
              exerciseName: exName,
              newValue: currentActualWeight,
              previousValue: previousPr,
              unit: "kg",
            });
            setKnownRecords(prev => ({ ...prev, [exKey]: currentActualWeight }));
            void supabase.from("personal_records").insert({
              athlete_id: athleteId,
              aluno_id: athleteId,
              exercicio: exName,
              valor: currentActualWeight,
              unidade: "kg",
              tipo: "carga",
              data_pr: new Date().toISOString().split("T")[0],
            });
          } else if (previousPr === undefined && currentActualWeight >= 15) {
            triggerPersonalRecordToast({
              exerciseName: exName,
              newValue: currentActualWeight,
              unit: "kg",
            });
            setKnownRecords(prev => ({ ...prev, [exKey]: currentActualWeight }));
            void supabase.from("personal_records").insert({
              athlete_id: athleteId,
              aluno_id: athleteId,
              exercicio: exName,
              valor: currentActualWeight,
              unidade: "kg",
              tipo: "carga",
              data_pr: new Date().toISOString().split("T")[0],
            });
          }
        }
      }
    }
  };

  const handleFinishWorkout = async () => {
    if(safetyPaused){toast.error("Revise o treino antes de concluir.");return;}
    if (!executionId || persisting) {
      toast.error(executionError ?? "A execução ainda não está pronta.");
      return;
    }

    if(doneSets===0){toast.error('Registre ao menos uma série antes de concluir.');return;}
    if(doneSets<totalSets&&!window.confirm(`Você registrou ${doneSets} de ${totalSets} séries. Encerrar com as séries realizadas?`))return;
    if(user&&(!navigator.onLine||readWorkoutOffline(user.id).operations.some(operation=>operation.params.p_execution_id===executionId))){
      try{
        if(liveTraining.training_data?.segments?.length){
          const minutes=Number(cardioMinutes.replace(',','.')),meters=Number(cardioMeters.replace(',','.'));
          if(!Number.isFinite(minutes)||minutes<=0||!Number.isFinite(meters)||meters<0){toast.error('Informe tempo e distância realizados no bloco de cardio.');return;}
          queueWorkout(user.id,{id:executionId+':endurance',rpc:'fn_save_endurance_progress',params:{p_execution_id:executionId,p_duration_seconds:Math.round(minutes*60),p_distance_m:meters,p_actual_segments:[]}});
        }
        queueWorkout(user.id,{id:executionId+':complete',rpc:'fn_complete_workout_execution',params:{p_execution_id:executionId,p_duration_seconds:workoutSeconds}});
        setExecutionStatus('completed');setTimerRunning(false);setFocusModeOpen(false);
        toast.info('Treino salvo neste aparelho. A conclusão e o XP serão confirmados quando a conexão voltar.');
        void syncWorkoutOffline(user.id).catch(()=>{});onBack();
      }catch(cause){toast.error(cause instanceof Error?cause.message:'Não foi possível guardar a conclusão.');}
      return;
    }
    saveLock.current=true;
    setPersisting(true);
    try {
      if (liveTraining.training_data?.segments?.length) {
        const minutes = Number(cardioMinutes.replace(",", "."));
        const meters = Number(cardioMeters.replace(",", "."));
        if (!Number.isFinite(minutes) || minutes <= 0 || !Number.isFinite(meters) || meters < 0) {
          toast.error("Informe tempo e distância realizados no bloco de cardio."); return;
        }
        const { data: progress, error: progressError } = await (supabase as any).rpc("fn_save_endurance_progress", {
          p_execution_id: executionId, p_duration_seconds: Math.round(minutes * 60),
          p_distance_m: meters, p_actual_segments: [],
        });
        if (progressError || !progress?.ok) { toast.error(progressError?.message || "Não foi possível salvar o bloco de cardio."); return; }
      }
      const { data, error } = await supabase.rpc("fn_complete_workout_execution", {
        p_execution_id: executionId,
        p_duration_seconds: workoutSeconds,
      });

      if (error) {
        const message = error.message?.toLowerCase() ?? "";
        const sessionLost = message.includes("access_denied") || message.includes("jwt") || message.includes("auth");
        toast.error(sessionLost
          ? "Sua sessão do treino expirou. Reabra o treino e tente concluir novamente."
          : `Não foi possível concluir: ${error.message}`);
        return;
      }

      if (!(data && typeof data === "object" && "ok" in data && data.ok)) {
        toast.error((data && typeof data === "object" && "error" in data && data.error === "no_completed_sets")
          ? "Conclua ao menos uma série antes de finalizar."
          : `Não foi possível concluir: ${(data && typeof data === "object" && "error" in data ? String(data.error) : "resposta inválida do servidor")}`);
        return;
      }

      if (workoutTimerRef.current) clearInterval(workoutTimerRef.current);
      setExecutionStatus('completed');
      if(user)clearWorkoutSnapshot(user.id,executionId);
      window.dispatchEvent(new Event('9fit:workout-updated'));
      window.dispatchEvent(new Event('9fit:sync_updated'));
      window.dispatchEvent(new Event('9fit:xp_awarded'));
      if ('completion_valid' in data && data.completion_valid === false) {
        toast.info('Sessão salva. Para contar como treino concluído, registre uma série e pelo menos 5 minutos.');
        onBack();
        return;
      }
      setTimerRunning(false);
      void mirrorEvent("workout_completed", {
        execution_id: executionId,
        training_id: training.id,
        training_name: liveTraining.training_name,
        duration_seconds: workoutSeconds,
        completed_sets: (data && typeof data === "object" && "completed_sets" in data ? data.completed_sets : 0),
      }).catch(()=>{});
      setFocusModeOpen(false);
      setShowPSE(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : "erro inesperado";
      toast.error(`Não foi possível concluir: ${message}`);
    } finally {
      saveLock.current=false;
      setPersisting(false);
    }
  };

  // For link training, open only after the component has mounted.
  useEffect(() => {
    if (liveTraining.training_type === "link" && liveTraining.html_file_url) {
      window.open(liveTraining.html_file_url, "_blank", "noopener,noreferrer");
      onBack();
    }
  }, [liveTraining.training_type, liveTraining.html_file_url, onBack]);

  if (liveTraining.training_type === "link" && liveTraining.html_file_url) return null;

  // P0: nunca abrir o player nem iniciar cronômetro sem execução persistida.
  if (!executionId || executionError) {
    const retry = () => {
      setExecutionError(null);
      setExecutionId(null);
      setExecutionAttempt((attempt) => attempt + 1);
    };
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6 text-center">
        <div className="max-w-sm space-y-4">
          {executionError ? <p className="text-sm text-destructive">{executionError}</p> : <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto" />}
          <p className="text-sm text-muted-foreground">{executionError ? "O treino não foi iniciado. Nada foi marcado como concluído." : "Preparando uma execução segura…"}</p>
          {executionError && <Button onClick={retry} className="w-full">Tentar novamente</Button>}
          <Button variant="ghost" onClick={onBack} className="w-full">Voltar</Button>
        </div>
      </div>
    );
  }

  async function setPainReview(pending:boolean){
    if(!executionId || painSaving.current)return;
    painSaving.current=true;
    if(pending){setSafetyPaused(true);setTimerRunning(false);setFocusModeOpen(false);}
    try{
      const {data:row,error:readError}=await supabase.from('workout_executions').select('notes').eq('id',executionId).eq('athlete_id',athleteId).single();if(readError)throw readError;
      const notes=(row.notes||'').split('[pain_review_pending]').join('').trim();
      const {error}=await supabase.from('workout_executions').update({notes:pending?`${notes}\n[pain_review_pending]`:notes||null}).eq('id',executionId).eq('athlete_id',athleteId).eq('status','in_progress').select('id').single();if(error)throw error;
      setSafetyPaused(pending);toast.success(pending?'Pausa registrada para revisão':'Registro retomado após sua confirmação de revisão');
    }catch{toast.error(pending?'Pausa ativa nesta tela; não foi possível salvar o relato. Tente novamente.':'Não foi possível retomar. Tente novamente.');}finally{painSaving.current=false;}
  }
  const assistance=currentExercise ? <div className="space-y-2"><WorkoutRonAssistance level={assistanceLevel} onLevelChange={setAssistanceLevel} trainingName={liveTraining.training_name} exercise={currentExercise} completedSets={completedSets[String(currentIdx)] || []} weight={weights[currentIdx] ?? null} actualReps={actualRepsByExercise[currentIdx] ?? null} executionId={executionId} paused={safetyPaused} onPain={()=>void setPainReview(true)} onReviewed={()=>void setPainReview(false)}/></div> : null;

  return (
    <div className="workout-session-root fitpro-orange min-h-screen bg-background flex flex-col">
      {updateReady && <p role="status" className="bg-primary/10 px-4 py-2 text-center text-xs text-primary">Atualização pronta. Ela será aplicada quando você sair deste treino.</p>}
      {/* Top Bar */}
      <div className="flex flex-wrap items-center gap-3 px-4 py-3 bg-card border-b border-primary/20 flex-shrink-0">
        <button onClick={onBack} aria-label="Voltar à visão geral" className="w-10 h-10 shrink-0 rounded-xl bg-primary/10 flex items-center justify-center">
          <ArrowLeft className="w-5 h-5 text-foreground" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-primary font-bold uppercase tracking-widest">{isStructured && visibleIndexes.length > 0 ? `${SESSION_PHASES.find(item => item.key === phase)?.title} · Etapa ${visiblePosition + 1} de ${visibleIndexes.length}` : 'Em execução'}</p>
          <p className="text-sm font-bold text-foreground break-words leading-snug">{liveTraining.training_name}</p>
        </div>
        <div className="flex items-center gap-2">
          {isStructured && currentExercise && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFocusModeOpen(true)}
              className="h-8 gap-1.5 px-2.5 rounded-lg border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 font-mono text-xs font-bold"
              title="Ativar Modo Foco (Maximiza exercício e oculta distrações)"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Modo Foco</span>
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowAdjustment(true)}
            className="h-8 w-8 p-0 text-foreground"
            title="Ajuste Rápido"
          >
            <Settings2 className="w-5 h-5" />
          </Button>

          <div className="flex items-center gap-1 text-primary">
            <Timer className="w-4 h-4" />
            <span className="text-sm font-mono font-bold">{formatTime(workoutSeconds)}</span>
          </div>
        </div>
      </div>

      {showAdjustment && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="w-full max-w-sm bg-card rounded-xl p-4">
             <TrainingAdjustmentBanner onClose={() => setShowAdjustment(false)} />
          </div>
        </div>
      )}

      {isStructured && <section className="mx-auto w-full max-w-5xl px-4" aria-label="Onde você está na sessão">
        <WorkoutPhaseGrid exercises={exercises} phase={phase} onChange={changePhase} completed={completedSets} />
      </section>}

      {dailyOverride && Boolean(dailyOverride.exercises || dailyOverride.intensity_pct || dailyOverride.fatigue_adjustment) && (
        <div className="mx-4 mb-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 flex items-center gap-2 text-xs text-primary">
          <Sparkles className="w-3.5 h-3.5" />
          Ajuste aplicado hoje
          {dailyOverride.intensity_pct && <span className="font-bold">• {dailyOverride.intensity_pct}%</span>}
          {typeof dailyOverride.fatigue_adjustment === "number" && (
            <span className="font-bold">• fadiga {dailyOverride.fatigue_adjustment > 0 ? "+" : ""}{dailyOverride.fatigue_adjustment}</span>
          )}
        </div>
      )}


      {readiness.data?.preferences?.enabled&&readiness.data.decision?.mode==='low'&&<p role="status" className="mx-4 mb-3 rounded-2xl border border-primary/25 p-3 text-sm">Hoje, priorize a técnica. {readiness.data.decision.flags.includes('no_failure_sets')?'A Sync orienta não fazer séries até a falha.':''} {readiness.data.decision.status==='applied'&&readiness.data.decision.warmup_add_min>0?`Inclua ${readiness.data.decision.warmup_add_min} minutos adicionais de aquecimento.`:''}</p>}
      {/* Content Area */}
      <div className="flex-1 overflow-auto px-4 pb-6">
        {isStructured && visibleIndexes.length > 0 ? (
          /* Structured Exercise View */
          <div className="space-y-3">
            {/* Exercise Navigation */}
            <div className="flex items-center justify-between">
              <button
                aria-label="Exercício anterior" onClick={() => previousIndex !== undefined && setCurrentIdx(previousIndex)}
                disabled={previousIndex === undefined}
                className="w-11 h-11 bg-muted rounded-xl flex items-center justify-center disabled:opacity-30"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <p className="text-xs text-muted-foreground font-bold uppercase tracking-wider" aria-live="polite">
                {currentExercise && nextSet !== undefined ? `Série ${nextSet + 1} de ${currentExercise.sets || 3}` : 'Séries registradas'}
              </p>
              <button
                aria-label="Próximo exercício" onClick={() => followingIndex !== undefined && setCurrentIdx(followingIndex)}
                disabled={followingIndex === undefined}
                className="w-11 h-11 bg-muted rounded-xl flex items-center justify-center disabled:opacity-30"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Current Exercise Card */}
            {currentExercise && (
              <div className="workout-exercise-card bg-card border border-white/10 rounded-3xl overflow-hidden">
                {/* Video/GIF player — usa o player real (loading, fallback, toggle gif/video) */}
                {currentExercise.exercise_id ? (
                  <ExerciseVideoPlayer
                    exerciseId={currentExercise.exercise_id}
                    exerciseName={currentExercise.name}
                    className="w-full aspect-video"
                    showGif={true}
                  />
                ) : currentExercise.video_url ? (
                  <div className="aspect-video bg-black">
                    {getYoutubeEmbedUrl(currentExercise.video_url) ? (
                      <iframe
                        src={getYoutubeEmbedUrl(currentExercise.video_url) as string}
                        className="w-full h-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                        title={currentExercise.name}
                      />
                    ) : (
                      <video
                        src={currentExercise.video_url}
                        controls
                        playsInline
                        className="w-full h-full object-cover"
                        title={currentExercise.name}
                      />
                    )}
                  </div>
                ) : currentExercise.gif_url ? (
                  <img src={currentExercise.gif_url} alt="" className="w-full h-48 object-cover" />
                ) : null}

                <div className="p-4 space-y-3">
                  <div>
                    <div className="flex items-start justify-between gap-3"><h2 className="text-2xl font-black leading-tight text-foreground">{normalizeExerciseDisplayName(currentExercise.name)}</h2><button type="button" onClick={openExecutionVideo} className="flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-primary"><Play className="h-4 w-4" aria-hidden="true" />Execução</button></div>
                    <div className="flex gap-1 mt-1 flex-wrap">
                      {currentExercise.target_muscles?.map((m: string) => (
                        <Badge key={m} variant="secondary" className="text-xs">{m}</Badge>
                      ))}
                      {currentExercise.override_locked && (
                        <Badge variant="outline" className="text-xs bg-amber-500/10 text-amber-600 border-amber-500/30">
                          🔒 Bloqueado pelo Prof.
                        </Badge>
                      )}
                    </div>
                  </div>

                  {/* Prescription */}
                  <div className="grid grid-cols-4 gap-2">
                    <div className="bg-muted/50 rounded-lg px-1 py-2 text-center">
                      <p className="text-[10px] text-muted-foreground uppercase">Séries</p>
                      <p className="text-base font-black text-foreground">{currentExercise.sets}</p>
                    </div>
                    <div className="bg-muted/50 rounded-lg px-1 py-2 text-center min-w-0">
                      <p className="text-[10px] text-muted-foreground uppercase">Reps</p>
                      <p className="text-sm sm:text-base font-bold leading-tight break-words text-primary">{formatWorkoutDose(currentExercise)}</p>
                    </div>
                    <div className="bg-muted/50 rounded-lg px-1 py-2 text-center">
                      <p className="text-[10px] text-muted-foreground uppercase">Descanso</p>
                      <p className="text-base font-black text-foreground">{currentExercise.rest_seconds != null ? `${currentExercise.rest_seconds}s` : "—"}</p>
                    </div>
                    <div className="bg-muted/50 rounded-lg px-1 py-2 text-center">
                      <p className="text-[10px] text-muted-foreground uppercase flex items-center justify-center gap-0.5">
                        <Gauge className="w-2.5 h-2.5" /> Cadência
                      </p>
                      <p className="text-base font-black text-foreground">{currentExercise.tempo || "—"}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3"><label className="block text-xs text-muted-foreground">Repetições realizadas nesta série (se aplicável)<input type="number" min="1" max="1000" step="1" value={actualRepsByExercise[currentIdx] ?? ""} onChange={e=>{const value=e.target.value;setActualRepsByExercise(previous=>{const next={...previous};if(value==="")delete next[currentIdx];else next[currentIdx]=Number(value);return next;});}} placeholder="Ex.: 10" className="mt-1 block w-full rounded-lg border border-border bg-card p-2 text-sm"/></label><label className="block text-xs text-muted-foreground">Carga em kg<input aria-label="Carga em kg" type="number" min="0" max="2000" step="0.5" value={currentWeight} disabled={persisting} onChange={e=>setWeight(Number(e.target.value))} className="mt-1 block min-h-11 w-full rounded-lg border bg-card p-2 text-sm"/></label></div>
                  {!focusModeOpen && assistance && <details className="rounded-xl border p-3"><summary className="cursor-pointer text-sm font-semibold">Orientação e ajuda durante a série</summary><div className="pt-3">{assistance}</div></details>}
                  {/* Set Tracking */}
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Suas séries</p>
                    <div className="flex flex-wrap gap-2">
                      {Array.from({ length: currentExercise.sets || 3 }).map((_, i) => {
                        const done = completedSets[`${currentIdx}`]?.[i] || false;
                        return (
                          <button
                            key={i}
                            aria-label={`Série ${i+1}: ${done?"concluída":"pendente"}`} aria-pressed={done} disabled={persisting||safetyPaused||executionStatus==='completed'}
                            onClick={() => toggleSet(currentIdx, i)}
                            className={`w-11 h-11 rounded-lg border-2 flex items-center justify-center font-bold text-sm transition-all ${
                              done
                                ? "bg-primary border-primary text-primary-foreground"
                                : i === nextSet
                                  ? "border-primary text-primary ring-2 ring-primary/40"
                                  : "border-border text-muted-foreground hover:border-primary/50"
                            }`}
                          >
                            {done ? <Check className="w-4 h-4" /> : i + 1}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {currentExercise.notes && (
                    <p className="text-xs text-muted-foreground italic bg-muted/30 p-2 rounded">
                      📝 {localizeExerciseNote(currentExercise.notes)}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Exercise List Mini */}
            <div className="space-y-1">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">{SESSION_PHASES.find(item => item.key === phase)?.title} · exercícios</p>
              {exercises.map((ex, idx: number) => {
                if (!visibleIndexes.includes(idx)) return null;
                const series = Number(ex.sets) || 3;
                const completed = completedSets[String(idx)]?.slice(0, series).filter(Boolean).length ?? 0;
                const allDone = completed === series;
                return (
                  <button
                    key={idx}
                    onClick={() => setCurrentIdx(idx)}
                    aria-current={idx === currentIdx ? 'step' : undefined}
                    className={`w-full flex min-h-11 items-center gap-2 px-2 py-1.5 rounded-lg text-left text-sm transition-colors ${
                      idx === currentIdx ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground hover:bg-muted/50"
                    } ${allDone ? "opacity-60" : ""}`}
                  >
                    <span className="w-5 text-xs font-bold">{idx + 1}.</span>
                    <span className="flex-1 truncate">{normalizeExerciseDisplayName(ex.name)}</span>
                    <span className="text-xs tabular-nums">{allDone ? "Feita" : idx === currentIdx ? "Agora" : `${completed}/${series} séries`}</span>
                    {allDone && <Check className="w-3 h-3 text-primary" />}
                  </button>
                );
              })}
            </div>
          </div>
        ) : isStructured ? (
          <section className="workout-phase-preview" aria-live="polite">
            <h2 className="text-xl font-bold">Nenhuma etapa prescrita nesta fase</h2>
            <p>Seu profissional ainda não publicou etapas de {SESSION_PHASES.find(item => item.key === phase)?.title.toLowerCase()} nesta sessão. As orientações e os materiais continuam no protocolo.</p>
            {nextPopulatedSessionPhase(exercises, phase) && <button type="button" className="mt-4 flex min-h-12 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground" onClick={() => changePhase(nextPopulatedSessionPhase(exercises, phase)!)}>Ir para {SESSION_PHASES.find(item => item.key === nextPopulatedSessionPhase(exercises, phase))?.title}</button>}
            <a className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline" href="/9fit/protocolo">Consultar protocolo</a>
          </section>
        ) : stillResolving ? (
          <div className="flex flex-col items-center justify-center h-64 gap-2">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-xs text-muted-foreground">Montando seu treino guiado...</p>
          </div>
        ) : loadingContent ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : htmlContent ? (
          <iframe
            srcDoc={injectMobileViewport(htmlContent)}
            sandbox="allow-scripts allow-popups allow-forms"
            className="w-full h-[60vh] border-0 rounded-lg"
            title={liveTraining.training_name}
          />
        ) : (
          <div className="flex items-center justify-center h-64">
            <p className="text-muted-foreground">Nenhum conteúdo disponível</p>
          </div>
        )}
        <details className="mt-4 rounded-xl border p-3 text-sm"><summary className="flex min-h-11 cursor-pointer items-center text-muted-foreground">Conectar relógio ou sensor</summary><WearableConnectBox isWorkoutActive={executionStatus!=='completed'} /></details>
      </div>

      {/* Bottom Controls */}
      <div className="flex-shrink-0 bg-card border-t border-border pb-[env(safe-area-inset-bottom)]">
      <section className="px-4 pt-3 pb-1 space-y-2" aria-label="Progresso e próxima ação">
        <div className="flex items-baseline justify-between gap-3 text-xs"><strong className="text-sm">{doneSets} de {totalSets} séries</strong><span role="status">{persisting?'Salvando série…':user && readWorkoutOffline(user.id).operations.some(item=>item.params.p_execution_id===executionId)?'Salvo neste aparelho · sincronização pendente':'Registros salvos'}</span></div>
        <progress className="h-2 w-full accent-orange-500" value={doneSets} max={totalSets||1} aria-label="Séries concluídas"/>
        {currentExercise && <Button className="h-auto min-h-14 w-full whitespace-normal bg-primary text-base font-bold text-primary-foreground hover:bg-primary/90 py-3" disabled={persisting||safetyPaused||timerRunning||executionStatus==='completed'} onClick={()=>nextSet!==undefined?void toggleSet(currentIdx,nextSet):followingIndex!==undefined?setCurrentIdx(followingIndex):phase==='preparation'?changePhase('training'):phase==='training'?changePhase('recovery'):void handleFinishWorkout()}>{timerRunning?'Descanse antes da próxima série':nextSet!==undefined?`Registrar série ${nextSet+1}`:followingIndex!==undefined?'Próxima etapa':phase==='preparation'?'Ir para o treino':phase==='training'?'Ir para o pós-treino':'Revisar e concluir sessão'}</Button>}
        {timerRunning && <Button variant="ghost" className="min-h-11 w-full text-muted-foreground" onClick={()=>{setTimerRunning(false);setTimerSeconds(0);}}>Encerrar descanso</Button>}
      </section>
        {/* Rest Timer */}
        <div className="px-4 py-3 border-b border-border">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs text-muted-foreground uppercase tracking-wider">Descanso</span>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => { setTimerSeconds(timerInitial); setTimerRunning(false); }}
                className="w-8 h-8 bg-muted rounded-sm flex items-center justify-center">
                <RotateCcw className="w-3 h-3 text-muted-foreground" />
              </button>
              <button onClick={() => setTimerRunning(!timerRunning)}
                className={`w-8 h-8 rounded-sm flex items-center justify-center ${
                  timerRunning ? "bg-primary/20 text-primary" : "bg-primary text-primary-foreground"
                }`}>
                {timerRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              </button>
              <span className={`text-lg font-mono font-black w-16 text-center ${
                timerSeconds === 0 ? "text-primary animate-pulse" : "text-foreground"
              }`}>
                {formatTime(timerSeconds)}
              </span>
            </div>
          </div>
          <div className="flex gap-2 mt-2">
            {[30, 45, 60, 90, 120].map(s => (
              <button key={s} onClick={() => { setTimerInitial(s); setTimerSeconds(s); setTimerRunning(false); }}
                className={`text-[10px] px-2 py-1 rounded-sm border transition-colors ${
                  timerInitial === s ? "bg-primary/20 border-primary/50 text-primary" : "bg-muted border-border text-muted-foreground"
                }`}>
                {s}s
              </button>
            ))}
          </div>
        </div>

        {/* Finish */}
        {!!liveTraining.training_data?.segments?.length && <div className="px-4 py-3 space-y-3 border-t border-border">
          <p className="text-sm font-semibold">Bloco de resistência do plano</p>
          {liveTraining.training_data.segments.map((segment, index) => <p key={index} className="text-xs text-muted-foreground">{segment.label || `Trecho ${index + 1}`} · {segment.distance_m ? `${segment.distance_m} m` : segment.duration_seconds ? `${Math.round(segment.duration_seconds / 60)} min` : ""}{segment.heart_rate_zone ? ` · ${segment.heart_rate_zone}` : ""}{segment.target_pace_seconds_per_km ? ` · ${Math.floor(segment.target_pace_seconds_per_km / 60)}:${String(segment.target_pace_seconds_per_km % 60).padStart(2, '0')}/km` : ""}{segment.target_speed_kmh ? ` · ${segment.target_speed_kmh} km/h` : ""}</p>)}
          <label className="block text-xs">Tempo realizado (min)<input className="mt-1 block w-full rounded border border-border bg-card p-2" inputMode="decimal" value={cardioMinutes} onChange={e=>setCardioMinutes(e.target.value)} /></label>
          <label className="block text-xs">Distância realizada (m; 0 se não se aplica)<input className="mt-1 block w-full rounded border border-border bg-card p-2" inputMode="decimal" value={cardioMeters} onChange={e=>setCardioMeters(e.target.value)} /></label>
        </div>}
        {(!isStructured || phase === 'recovery') && <div className="px-4 py-3">
          <Button onClick={()=>void handleFinishWorkout()} disabled={!executionId || persisting || safetyPaused || executionStatus === 'completed'}
            className="w-full bg-primary text-primary-foreground font-black italic uppercase py-6 text-base">
            {persisting ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Zap className="w-5 h-5 mr-2" />}
            {persisting ? "Salvando..." : "Concluir Treino"}
          </Button>
        </div>}
      </div>

      {/* Focus Mode Component */}
      {isStructured && currentExercise && (
        <FocusMode
          isOpen={focusModeOpen}
          onClose={() => setFocusModeOpen(false)}
          onViewExecution={openExecutionVideo}
          exercise={currentExercise}
          currentIdx={currentIdx}
          totalExercises={exercises.length}
          currentWeight={currentWeight}
          onWeightChange={setWeight}
          completedSets={completedSets[`${currentIdx}`] || []}
          onToggleSet={(setIdx) => toggleSet(currentIdx, setIdx)}
          onNextExercise={() => followingIndex !== undefined ? setCurrentIdx(followingIndex) : changePhase(phase === "preparation" ? "training" : "recovery")}
          onPrevExercise={() => previousIndex !== undefined && setCurrentIdx(previousIndex)}
          canNext={currentIdx < exercises.length - 1}
          canPrev={currentIdx > 0}
          timerSeconds={timerSeconds}
          timerRunning={timerRunning}
          timerInitial={timerInitial}
          onResetTimer={() => {
            setTimerSeconds(timerInitial);
            setTimerRunning(false);
          }}
          onToggleTimer={() => setTimerRunning(!timerRunning)}
          onSetTimerPreset={(s) => {
            setTimerInitial(s);
            setTimerSeconds(s);
            setTimerRunning(false);
          }}
          workoutSeconds={workoutSeconds}
          onFinishWorkout={handleFinishWorkout}
          persisting={persisting || safetyPaused}
          assistance={<div className="space-y-3"><label className="block text-xs text-muted-foreground">Repetições realizadas nesta série (se aplicável)<input type="number" min="1" max="1000" step="1" value={actualRepsByExercise[currentIdx] ?? ""} onChange={e=>{const value=e.target.value;setActualRepsByExercise(previous=>{const next={...previous};if(value==="")delete next[currentIdx];else next[currentIdx]=Number(value);return next;});}} placeholder="Ex.: 10" className="mt-1 block w-full rounded-lg border border-border bg-card p-2 text-sm"/></label>{assistance}</div>}
        />
      )}

      <Dialog open={showVideo} onOpenChange={open => {
        setShowVideo(open);
        if (!open && restoreFocusAfterVideo.current) {
          restoreFocusAfterVideo.current = false;
          setFocusModeOpen(true);
        }
      }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Ver execução · {normalizeExerciseDisplayName(currentExercise?.name)}</DialogTitle></DialogHeader>
          {showVideo && currentExercise && (currentExercise.exercise_id ? (
            <ExerciseVideoPlayer exerciseId={currentExercise.exercise_id} exerciseName={currentExercise.name} className="aspect-video w-full" autoPlay showGif />
          ) : currentExercise.video_url ? (
            getYoutubeEmbedUrl(currentExercise.video_url) ? <iframe title={currentExercise.name || 'Execução'} src={getYoutubeEmbedUrl(currentExercise.video_url)!} className="aspect-video w-full" allowFullScreen /> : <video controls playsInline src={currentExercise.video_url} className="aspect-video w-full" />
          ) : currentExercise.gif_url ? <img src={currentExercise.gif_url} alt={currentExercise.name || 'Execução'} className="max-h-96 w-full object-contain" /> : <p className="text-sm text-muted-foreground">Ainda não há demonstração disponível para este exercício.</p>)}
        </DialogContent>
      </Dialog>
      <PostWorkoutModal open={showPSE} onClose={() => { setShowPSE(false); onFinish(); }}
        athleteId={athleteId} executionId={executionId} trainingName={liveTraining.training_name} />
    </div>
  );
}
