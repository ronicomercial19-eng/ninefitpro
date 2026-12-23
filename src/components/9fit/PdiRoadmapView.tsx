import { useEffect } from 'react';
import { CheckCircle2, Circle } from "lucide-react";
import { useActivationProgress } from '@/hooks/useActivationProgress';
import { useActivitySummary } from '@/hooks/useActivitySummary';
import { workoutMilestone } from '@/lib/workoutCounts';

export function PdiRoadmapView() {
  const {completed,reload}=useActivationProgress();
  useEffect(()=>{const refresh=()=>void reload();window.addEventListener('9fit:activation-updated',refresh);return()=>window.removeEventListener('9fit:activation-updated',refresh)},[reload]);
  // Fonte única: mesmo total histórico do card de progresso e da ficha
  // (loadActivitySummary). Antes esta tela fazia a própria contagem.
  const activity=useActivitySummary();
  const count=activity.isError?null:activity.data?.total??null;
  const milestone=workoutMilestone(count);
  const milestones=[
    {label:'Primeiro plano registrado',completed:completed.has('first_plan')},
    {label:count==null?'Primeiro treino concluído · aguardando registros':`Primeiro treino concluído · ${count} no histórico`,completed:count!=null&&count>=1},
    {label:milestone?milestone.label:'Primeiros 10 treinos · aguardando registros',completed:milestone?.reached??false},
  ];
  return (
    <div className="p-4 space-y-4">
      <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Roadmap de Conquistas</h3>
      <div className="space-y-4">
        {milestones.map((m, i) => (
          <div key={i} className="flex items-center gap-3">
            {m.completed ? <CheckCircle2 className="w-5 h-5 text-primary" /> : <Circle className="w-5 h-5 text-muted-foreground" />}
            <span className={`text-sm ${m.completed ? "text-foreground" : "text-muted-foreground"}`}>{m.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
