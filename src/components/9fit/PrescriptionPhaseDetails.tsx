import { useState } from 'react';
import { Link } from 'react-router-dom';
import { WorkoutPhaseGrid } from './WorkoutPhaseGrid';
import { phaseExerciseIndexes, SESSION_PHASES, type SessionPhase } from '@/lib/workoutPhases';
import { resolveInitialSessionPhase, sessionPhaseSummary } from '@/lib/sessionPhaseSelection';
import { formatWorkoutDose, normalizeExerciseDisplayName, exerciseDisplayNotes } from '@/lib/workoutDose';
import { isExecutableTraining } from '@/lib/executableTraining';
import type { AssignedTraining } from '@/lib/assignedProtocols';

export function PrescriptionPhaseDetails({ training }: { training: AssignedTraining }) {
  const data = training.training_data || {}, protocol = data.protocol || {};
  const exercises = Array.isArray(data.exercises) ? data.exercises : [];
  // Abre na primeira fase com etapas reais; fase vazia só por toque explícito.
  const [selectedPhase, setSelectedPhase] = useState<SessionPhase | null>(null);
  const phase = selectedPhase ?? resolveInitialSessionPhase(exercises);
  const indexes = phaseExerciseIndexes(exercises, phase);
  return <section aria-label="Seu protocolo em detalhes" className="space-y-5">
    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {Object.entries({ Objetivo: protocol.objective || data.goal, Método: protocol.method, Frequência: protocol.weekly_frequency ? `${protocol.weekly_frequency} dias por semana` : undefined, Validade: [training.start_date, training.end_date].filter(Boolean).map(value => new Date(`${value}T12:00:00`).toLocaleDateString('pt-BR')).join(' → ') }).filter(([,value]) => !!value).map(([label,value]) => <div className="rounded-2xl border border-current/15 p-4" key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-2 text-sm font-semibold break-words">{String(value)}</dd></div>)}
    </dl>
    {protocol.observations && <div className="rounded-2xl border border-current/15 p-4"><h3 className="font-semibold">Orientações do profissional</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{String(protocol.observations)}</p></div>}
    {exercises.length > 0 && <div>
      <h3 className="text-lg font-semibold">Da prescrição à prática</h3><p className="mt-1 text-sm text-muted-foreground">Consulte cada fase, com as doses e orientações publicadas.</p>
      <p className="mt-2 text-xs text-muted-foreground" role="status">{sessionPhaseSummary(exercises)}. Fases sem etapas não recebem movimentos automáticos.</p>
      <WorkoutPhaseGrid exercises={exercises} phase={phase} onChange={setSelectedPhase} />
      <div className="workout-phase-preview" aria-live="polite"><h3>{SESSION_PHASES.find(item => item.key === phase)?.title}</h3>
        {indexes.length ? <ol>{indexes.map(index => {const ex=exercises[index];return <li key={index}><strong>{normalizeExerciseDisplayName(ex.name || ex.exercise_name)}</strong><p>{ex.sets} séries · {formatWorkoutDose(ex)}{ex.rest_seconds != null ? ` · descanso ${ex.rest_seconds} s` : ''}{ex.tempo ? ` · cadência ${ex.tempo}` : ''}</p>{exerciseDisplayNotes(ex.notes) && <p className="whitespace-pre-wrap">{exerciseDisplayNotes(ex.notes)}</p>}</li>;})}</ol> : <p>Não há etapas publicadas nesta fase. O treino não adiciona movimentos automaticamente.</p>}
        {isExecutableTraining(training) && <Link className="mt-5 flex min-h-12 items-center justify-center rounded-xl bg-[#ef7a45] px-4 text-sm font-semibold text-[#241007]" to={`/9fit/train?assignment=${encodeURIComponent(training.id)}&phase=${resolveInitialSessionPhase(exercises, phase)}`}>Conferir e iniciar esta prescrição</Link>}
      </div>
    </div>}
  </section>;
}
