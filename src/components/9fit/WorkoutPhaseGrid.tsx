import { Check, Dumbbell, Sparkles, Wind, ArrowUpRight } from 'lucide-react';
import { SESSION_PHASES, phaseExerciseIndexes, phaseProgress, type SessionPhase } from '@/lib/workoutPhases';
import './workout-phases.css';

export function WorkoutPhaseGrid({ exercises, phase, onChange, completed = {} }: {
  exercises: readonly { sets?: unknown }[]; phase: SessionPhase;
  onChange: (phase: SessionPhase) => void; completed?: Record<string, boolean[]>;
}) {
  const icons = [Sparkles, Dumbbell, Wind];
  return <div className="workout-phase-grid" role="group" aria-label="Fases da sessão">
    {SESSION_PHASES.map((item, index) => {
      const indexes = phaseExerciseIndexes(exercises, item.key), progress = phaseProgress(exercises, indexes, completed), Icon = icons[index];
      return <button key={item.key} type="button" aria-pressed={phase === item.key} aria-label={`${item.title}: ${indexes.length ? `${indexes.length} ${indexes.length === 1 ? 'etapa prescrita' : 'etapas prescritas'}` : 'sem etapas prescritas'}`} onClick={() => onChange(item.key)} className="workout-phase-tile">
        <span className="workout-phase-top">FASE {index + 1}{progress.complete ? <Check size={14} aria-label="Concluída" /> : <ArrowUpRight size={14} aria-hidden="true" />}</span>
        <Icon className="workout-phase-symbol" size={26} aria-hidden="true" />
        <strong>{item.title}</strong>
        <span className="workout-phase-caption">{progress.complete ? 'Concluída' : indexes.length ? `${progress.done}/${progress.total} séries` : 'Sem etapas prescritas'}</span>
      </button>;
    })}
  </div>;
}
