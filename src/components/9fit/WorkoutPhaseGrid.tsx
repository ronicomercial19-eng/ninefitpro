import { Check } from 'lucide-react';
import { SESSION_PHASES, phaseExerciseIndexes, phaseProgress, type SessionPhase } from '@/lib/workoutPhases';
import './workout-phases.css';

/**
 * Fases compactas da sessão: nome -> estado (feita / atual / próxima).
 * Só apresentação: a fase ativa continua vindo de `phase` e o toque
 * continua chamando `onChange`. Sem card gigante, sem laranja vazio:
 * laranja marca apenas a fase atual (borda + estado), feita ganha check.
 */
export function WorkoutPhaseGrid({ exercises, phase, onChange, completed = {} }: {
  exercises: readonly { sets?: unknown }[]; phase: SessionPhase;
  onChange: (phase: SessionPhase) => void; completed?: Record<string, boolean[]>;
}) {
  const currentIndex = SESSION_PHASES.findIndex(item => item.key === phase);
  return <div className="workout-phase-grid" role="group" aria-label="Fases da sessão">
    {SESSION_PHASES.map((item, index) => {
      const indexes = phaseExerciseIndexes(exercises, item.key);
      const progress = phaseProgress(exercises, indexes, completed);
      const state = progress.complete ? 'feita'
        : item.key === phase ? 'atual'
        : !indexes.length ? 'sem-etapas'
        : index > currentIndex ? 'proxima' : 'pendente';
      const stateLabel = state === 'feita' ? 'Feita'
        : state === 'atual' ? 'Agora'
        : state === 'sem-etapas' ? 'Sem etapas'
        : state === 'proxima' ? 'Próxima' : 'Pendente';
      const detail = indexes.length && progress.total > 0
        ? `${progress.done}/${progress.total} séries`
        : indexes.length ? `${indexes.length} ${indexes.length === 1 ? 'etapa' : 'etapas'}` : '';
      return <button key={item.key} type="button" data-state={state}
        aria-pressed={phase === item.key}
        aria-current={state === 'atual' ? 'step' : undefined}
        aria-label={`${item.title}: ${stateLabel.toLowerCase()}${detail ? `, ${detail}` : ''}`}
        onClick={() => onChange(item.key)} className="workout-phase-tile">
        <span className="workout-phase-name">
          {state === 'feita' && <Check size={14} aria-hidden="true" />}
          <strong>{item.title}</strong>
        </span>
        <span className="workout-phase-state">{stateLabel}{detail ? ` · ${detail}` : ''}</span>
      </button>;
    })}
  </div>;
}
