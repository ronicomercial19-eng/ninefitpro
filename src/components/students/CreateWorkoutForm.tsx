import { useState, useEffect, useRef } from "react";
import { SESSION_PHASES, exerciseSessionPhase, type SessionPhase } from '@/lib/workoutPhases';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  ArrowLeft, ArrowRight, Search, Plus, Minus, Trash2, Dumbbell, Save, GripVertical, Check
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { mirrorEvent } from "@/services/intelligenceHub.service";

interface Exercise {
  id: string;
  name: string;
  target_muscles: string[];
  equipment: string | null;
  gif_url: string | null;
  video_url: string | null;
  external_video_id: string | null;
}

interface PrescribedExercise {
  session_phase?: SessionPhase;
  exercise_id: string;
  name: string;
  target_muscles: string[];
  gif_url: string | null;
  video_url: string | null;
  external_video_id: string | null;
  sets: number;
  reps: string;
  rest_seconds: number;
  tempo: string;
  notes: string;
  training_day: string;
}

interface CreateWorkoutFormProps {
  studentId: string;
  studentName: string;
  onSuccess: () => void;
  onCancel: () => void;
  onBusyChange?: (busy:boolean)=>void;
  initialAssignment?: {id:string;training_name:string;training_description?:string;training_data:Record<string,any>;updated_at?:string|null};
}

const WEEKDAYS = [
  { key: "segunda", label: "Seg" },
  { key: "terca", label: "Ter" },
  { key: "quarta", label: "Qua" },
  { key: "quinta", label: "Qui" },
  { key: "sexta", label: "Sex" },
  { key: "sabado", label: "Sáb" },
  { key: "domingo", label: "Dom" },
];

export function CreateWorkoutForm({ studentId, studentName, onSuccess, onCancel, initialAssignment, onBusyChange }: CreateWorkoutFormProps) {
  const initialData=initialAssignment?.training_data;
  const saveLock=useRef(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [saving, setSaving] = useState(false);
  useEffect(()=>{onBusyChange?.(saving);return()=>onBusyChange?.(false);},[saving,onBusyChange]);

  // Step 1: Metadata
  const [name, setName] = useState(initialAssignment?.training_name||'');
  const [description, setDescription] = useState(initialAssignment?.training_description||'');
  const [selectedDays, setSelectedDays] = useState<string[]>(Array.isArray(initialData?.training_days)?initialData.training_days:[]);
  const [duration, setDuration] = useState(initialData?.estimated_duration||45);

  // Protocol block
  const [protocolObjective, setProtocolObjective] = useState(initialData?.protocol?.objective||'hipertrofia');
  const [protocolMethod, setProtocolMethod] = useState(initialData?.protocol?.method||'linear');
  const [protocolObservations, setProtocolObservations] = useState(initialData?.protocol?.observations||'');
  const [weeklyFrequency, setWeeklyFrequency] = useState(initialData?.protocol?.weekly_frequency||4);

  // Step 2: Exercise selection
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [muscleFilter, setMuscleFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [loadingExercises, setLoadingExercises] = useState(true);
  const [previewVideoId, setPreviewVideoId] = useState<string | null>(null);

  // Step 3: Prescription
  const [prescribed, setPrescribed] = useState<PrescribedExercise[]>(Array.isArray(initialData?.exercises)?initialData.exercises.map(row=>({...row,name:row.name||row.exercise_name||'',sets:row.sets??3,reps:String(row.reps??row.reps_range??''),rest_seconds:row.rest_seconds??60,tempo:row.tempo||'',notes:row.notes||'',training_day:row.training_day||'segunda'})):[]);

  useEffect(() => {
    fetchExercises();
  }, []);

  const fetchExercises = async () => {
    setLoadingExercises(true);
    const { data } = await supabase
      .from("exercises")
      .select("id, name, target_muscles, equipment, gif_url, video_url, external_video_id")
      .order("name")
      .limit(2000);
    setExercises(data || []);
    setLoadingExercises(false);
  };

  const allMuscles = [...new Set(exercises.flatMap(e => e.target_muscles || []))].sort();
  const allCategories = [...new Set(exercises.map(e => e.equipment).filter(Boolean) as string[])].sort();

  const filtered = exercises.filter(e => {
    const matchSearch = e.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchMuscle = muscleFilter === "all" || (e.target_muscles || []).some(m => m.toLowerCase().includes(muscleFilter.toLowerCase()));
    const matchCat = categoryFilter === "all" || e.equipment === categoryFilter;
    return matchSearch && matchMuscle && matchCat;
  });

  const toggleDay = (day: string) => {
    setSelectedDays(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]);
  };

  const addExercise = (exercise: Exercise) => {
    if (prescribed.find(p => p.exercise_id === exercise.id)) {
      toast.info("Exercício já adicionado");
      return;
    }
    setPrescribed(prev => [...prev, {
      exercise_id: exercise.id,
      name: exercise.name,
      target_muscles: exercise.target_muscles,
      gif_url: exercise.gif_url,
      video_url: exercise.video_url,
      external_video_id: exercise.external_video_id,
      sets: 3,
      reps: "12",
      rest_seconds: 60,
      tempo: "2-0-2",
      notes: "",
      training_day: selectedDays[0] || "segunda",
    }]);
  };

  const removeExercise = (idx: number) => {
    setPrescribed(prev => prev.filter((_, i) => i !== idx));
  };

  const updateExercise = <K extends keyof PrescribedExercise>(idx: number, field: K, value: PrescribedExercise[K]) => {
    setPrescribed(prev => prev.map((p, i) => i === idx ? { ...p, [field]: value } : p));
  };

  const handleSave = async () => {
    if(saveLock.current)return;
    if (!name.trim()) { toast.error("Nome do treino é obrigatório"); return; }
    if (prescribed.length === 0) { toast.error("Adicione pelo menos 1 exercício"); return; }
    if(prescribed.some(row=>!row.name.trim()||!Number.isInteger(Number(row.sets))||Number(row.sets)<1||Number(row.sets)>100||!String(row.reps).trim()||!Number.isFinite(Number(row.rest_seconds))||Number(row.rest_seconds)<0)){toast.error('Revise os exercícios, as séries, as repetições e os descansos.');return;}

    saveLock.current=true;
    setSaving(true);
    try {
      const { data: session } = await supabase.auth.getSession();
      const coachId = session.session?.user?.id;
      if(!coachId)throw Error('Entre novamente para salvar o treino.');

      const trainingData = {
        ...initialData,
        protocol: {
          ...initialData?.protocol,
          objective: protocolObjective,
          method: protocolMethod,
          observations: protocolObservations,
          weekly_frequency: weeklyFrequency,
        },
        exercises: prescribed.map((p, idx) => ({
          ...p,
          order: idx + 1,
          exercise_id: p.exercise_id,
          name: p.name,
          target_muscles: p.target_muscles,
          gif_url: p.gif_url,
          video_url: p.video_url,
          external_video_id: p.external_video_id,
          sets: p.sets,
          reps: p.reps,
          rest_seconds: p.rest_seconds,
          tempo: p.tempo,
          notes: p.notes,
          training_day: p.training_day || selectedDays[0] || "segunda",
          override_locked: (p as PrescribedExercise & {override_locked?:boolean}).override_locked??false,
        })),
        training_days: selectedDays,
        estimated_duration: duration,
        exercise_count: prescribed.length,
      };

      let error: {message:string}|null=null;
      if(initialAssignment){
        let query=supabase.from('student_training_assignments').update({training_name:name.trim(),training_description:description.trim()||null,training_data:trainingData,updated_at:new Date().toISOString()}).eq('id',initialAssignment.id).eq('student_id',studentId);
        query=initialAssignment.updated_at?query.eq('updated_at',initialAssignment.updated_at):query.is('updated_at',null);
        const result=await query.select('id').single();error=result.error;
      }else{
      const result = await supabase.from("student_training_assignments").insert({
        student_id: studentId,
        created_by: coachId,
        training_name: name.trim(),
        training_description: description.trim() || null,
        training_type: "structured",
        training_data: trainingData,
        start_date: new Date().toISOString().split("T")[0],
        is_active: true,
      });
      error=result.error;
      }

      if (error) throw error;
      toast.success(initialAssignment?'Treino atualizado com sucesso!':'Treino criado com sucesso!');
      window.dispatchEvent(new Event('9fit:workout-updated'));
      if(!initialAssignment)void mirrorEvent("workout_assigned", {
        athlete_id: studentId,
        training_type: "structured",
        exercise_count: prescribed.length,
      }, studentId);
      onSuccess();
    } catch (err: unknown) {
      console.error(err);
      const message = err instanceof Error ? err.message : "";
      toast.error("Erro ao salvar treino: " + message);
    } finally {
      saveLock.current=false;
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <div>
          <h2 className="text-lg font-bold">{initialAssignment?'Editar treino atribuído':'Criar Treino Estruturado'}</h2>
          <p className="text-sm text-muted-foreground">Para: {studentName}</p>
        </div>
      </div>

      {/* Steps indicator */}
      <div className="flex gap-2">
        {[1, 2, 3].map(s => (
          <div key={s} className={`flex-1 h-1.5 rounded-full ${step >= s ? "bg-primary" : "bg-muted"}`} />
        ))}
      </div>

      {/* Step 1: Metadata */}
      {step === 1 && (
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium">Nome do Treino *</label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="Ex: Treino A - Superior" />
          </div>
          <div>
            <label className="text-sm font-medium">Descrição</label>
            <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Objetivos e observações" rows={3} />
          </div>
          <div>
            <label className="text-sm font-medium">Dias da Semana</label>
            <div className="flex gap-2 mt-1">
              {WEEKDAYS.map(d => (
                <button
                  key={d.key}
                  onClick={() => toggleDay(d.key)}
                  className={`px-3 py-2 rounded-md text-xs font-bold transition-colors ${
                    selectedDays.includes(d.key)
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="text-sm font-medium">Duração estimada (min)</label>
            <Input type="number" value={duration} onChange={e => setDuration(Number(e.target.value))} min={10} max={180} />
          </div>

          {/* Protocol Block */}
          <div className="border rounded-md p-3 bg-muted/30 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">📋 Protocolo</p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-muted-foreground">Objetivo</label>
                <select
                  value={protocolObjective}
                  onChange={e => setProtocolObjective(e.target.value)}
                  className="w-full bg-background border border-input rounded-md px-2 py-1.5 text-sm"
                >
                  <option value="hipertrofia">Hipertrofia</option>
                  <option value="forca">Força</option>
                  <option value="resistencia">Resistência</option>
                  <option value="performance">Performance</option>
                  <option value="reabilitacao">Reabilitação</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Método</label>
                <select
                  value={protocolMethod}
                  onChange={e => setProtocolMethod(e.target.value)}
                  className="w-full bg-background border border-input rounded-md px-2 py-1.5 text-sm"
                >
                  <option value="linear">Linear</option>
                  <option value="ondulatorio">Ondulatório</option>
                  <option value="conjugado">Conjugado</option>
                  <option value="blocos">Blocos</option>
                  <option value="livre">Livre</option>
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Frequência semanal</label>
              <Input
                type="number" min={1} max={7}
                value={weeklyFrequency}
                onChange={e => setWeeklyFrequency(Number(e.target.value))}
                className="h-8"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Observações estruturadas</label>
              <Textarea
                value={protocolObservations}
                onChange={e => setProtocolObservations(e.target.value)}
                placeholder="Ex: progressão de carga 2.5kg/semana; deload na 4ª semana..."
                rows={2}
              />
            </div>
          </div>
          <Button onClick={() => setStep(2)} disabled={!name.trim()} className="w-full">
            Próximo: Selecionar Exercícios <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </div>
      )}

      {/* Step 2: Exercise Selection */}
      {step === 2 && (
        <div className="space-y-4">
          <div className="flex flex-col gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input placeholder="Buscar exercício..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-10" />
            </div>
            <div className="flex gap-2">
              <select
                value={categoryFilter}
                onChange={e => setCategoryFilter(e.target.value)}
                className="flex-1 bg-background border border-input rounded-md px-3 py-2 text-sm"
              >
                <option value="all">Todas categorias</option>
                {allCategories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <select
                value={muscleFilter}
                onChange={e => setMuscleFilter(e.target.value)}
                className="flex-1 bg-background border border-input rounded-md px-3 py-2 text-sm"
              >
                <option value="all">Todos músculos</option>
                {allMuscles.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <p className="text-xs text-muted-foreground">{filtered.length} de {exercises.length} exercícios da biblioteca</p>
          </div>

          {/* Preview Modal */}
          {previewVideoId && (
            <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setPreviewVideoId(null)}>
              <div className="w-full max-w-2xl aspect-video" onClick={e => e.stopPropagation()}>
                <iframe
                  src={`https://www.youtube.com/embed/${previewVideoId}?autoplay=1`}
                  className="w-full h-full rounded-lg"
                  allow="autoplay; encrypted-media"
                  allowFullScreen
                />
                <Button variant="outline" size="sm" className="mt-2" onClick={() => setPreviewVideoId(null)}>Fechar</Button>
              </div>
            </div>
          )}

          {/* Selected count */}
          {prescribed.length > 0 && (
            <div className="flex items-center gap-2 text-sm text-primary font-medium">
              <Check className="w-4 h-4" />
              {prescribed.length} exercício(s) selecionado(s)
            </div>
          )}

          {/* Exercise list */}
          <div className="max-h-[400px] overflow-y-auto space-y-2">
            {loadingExercises ? (
              <p className="text-center py-8 text-muted-foreground">Carregando...</p>
            ) : filtered.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground">Nenhum exercício encontrado. Sincronize a biblioteca primeiro.</p>
            ) : (
              filtered.map(exercise => {
                const isSelected = prescribed.some(p => p.exercise_id === exercise.id);
                return (
                  <div
                    key={exercise.id}
                    className={`flex items-center gap-3 p-3 border rounded-lg cursor-pointer transition-colors ${
                      isSelected ? "border-primary bg-primary/5" : "hover:bg-muted/50"
                    }`}
                    onClick={() => isSelected ? undefined : addExercise(exercise)}
                  >
                    {exercise.gif_url ? (
                      <img src={exercise.gif_url} alt="" className="w-12 h-12 rounded object-cover flex-shrink-0" />
                    ) : (
                      <div className="w-12 h-12 bg-muted rounded flex items-center justify-center flex-shrink-0">
                        <Dumbbell className="w-5 h-5 text-muted-foreground" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{exercise.name}</p>
                      <div className="flex gap-1 mt-0.5">
                        {exercise.target_muscles?.slice(0, 2).map(m => (
                          <Badge key={m} variant="secondary" className="text-[10px] px-1.5 py-0">{m}</Badge>
                        ))}
                      </div>
                    </div>
                    {exercise.external_video_id && (
                      <button
                        onClick={(e) => { e.stopPropagation(); setPreviewVideoId(exercise.external_video_id!); }}
                        className="p-1.5 rounded hover:bg-primary/10 text-primary flex-shrink-0"
                        title="Ver vídeo"
                      >
                        ▶
                      </button>
                    )}
                    {isSelected ? (
                      <Check className="w-5 h-5 text-primary flex-shrink-0" />
                    ) : (
                      <Plus className="w-5 h-5 text-muted-foreground flex-shrink-0" />
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setStep(1)} className="flex-1">Voltar</Button>
            <Button onClick={() => setStep(3)} disabled={prescribed.length === 0} className="flex-1">
              Próximo: Prescrição <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        </div>
      )}

      {/* Step 3: Prescription */}
      {step === 3 && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">Defina séries, repetições e descanso para cada exercício.</p>

          <div className="space-y-3 max-h-[450px] overflow-y-auto">
            {prescribed.map((p, idx) => (
              <Card key={p.exercise_id}>
                <CardContent className="p-3">
                  <div className="flex items-center gap-2 mb-3">
                    <GripVertical className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                    <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded font-bold">{idx + 1}</span>
                    <p className="font-medium text-sm truncate flex-1">{p.name}</p>
                    <button onClick={() => removeExercise(idx)}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <label className="col-span-4 text-xs text-muted-foreground">Fase da sessão
                      <select aria-label={`Fase de ${p.name}`} value={p.session_phase || exerciseSessionPhase(p)} onChange={event => updateExercise(idx, 'session_phase', event.target.value as SessionPhase)} className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground">
                        {SESSION_PHASES.map(phase => <option key={phase.key} value={phase.key}>{phase.title}</option>)}
                      </select>
                    </label>
                    <div>
                      <label className="text-[10px] text-muted-foreground uppercase">Séries</label>
                      <Input
                        type="number" min={1} max={10} value={p.sets}
                        onChange={e => updateExercise(idx, "sets", Number(e.target.value))}
                        className="h-8 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-muted-foreground uppercase">Reps</label>
                      <Input
                        value={p.reps}
                        onChange={e => updateExercise(idx, "reps", e.target.value)}
                        className="h-8 text-sm" placeholder="12"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-muted-foreground uppercase">Desc (s)</label>
                      <Input
                        type="number" min={0} value={p.rest_seconds}
                        onChange={e => updateExercise(idx, "rest_seconds", Number(e.target.value))}
                        className="h-8 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-muted-foreground uppercase">Tempo</label>
                      <Input
                        value={p.tempo}
                        onChange={e => updateExercise(idx, "tempo", e.target.value)}
                        className="h-8 text-sm" placeholder="2-0-2"
                      />
                    </div>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-muted-foreground uppercase">Dia de treino</label>
                      <select
                        value={p.training_day}
                        onChange={e => updateExercise(idx, "training_day", e.target.value)}
                        className="w-full h-8 bg-background border border-input rounded-md px-2 text-xs"
                      >
                        {WEEKDAYS.map(d => <option key={d.key} value={d.key}>{d.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-muted-foreground uppercase">Observações</label>
                      <Input
                        value={p.notes}
                        onChange={e => updateExercise(idx, "notes", e.target.value)}
                        placeholder="(opcional)" className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setStep(2)} className="flex-1">Voltar</Button>
            <Button onClick={handleSave} disabled={saving} className="flex-1">
              <Save className="w-4 h-4 mr-2" />
              {saving ? "Salvando..." : "Salvar Treino"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
