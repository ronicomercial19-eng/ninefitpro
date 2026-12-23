import { useSyncScore } from "@/hooks/useSyncScore";
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AchievementShareSheet, type Achievement } from '@/components/9fit/AchievementShareSheet';
import { BottomNavigation } from '@/components/9fit/BottomNavigation';
import { useAthleteId } from '@/hooks/useAthleteId';
import { useAthleteScores } from '@/hooks/useAthleteScores';
import { useActivitySummary } from '@/hooks/useActivitySummary';
import { loadProgressScreen } from '@/services/activitySummary';
import { workoutMilestone } from '@/lib/workoutCounts';
import { Loader2 } from 'lucide-react';


export default function NineFitCompartilhar() {
  const { athleteId, athleteName, loading: athleteLoading, error: athleteError } = useAthleteId();
  const scores = useAthleteScores(athleteId);
  const sync=useSyncScore(athleteId);
  const activity = useActivitySummary();
  const client = useQueryClient();
  const progress = useQuery({ queryKey: ['progress-screen', athleteId], queryFn: () => loadProgressScreen(athleteId!), enabled: !!athleteId });
  const [params] = useSearchParams();
  const [achievement, setAchievement] = useState<Achievement | null>(null);
  useEffect(() => {
    const refresh = () => { void client.invalidateQueries({ queryKey: ['progress-screen', athleteId] }); setAchievement(null); };
    const events = ['9fit:workout-updated', '9fit:profile-updated', '9fit:sync_updated'];
    events.forEach(event => window.addEventListener(event, refresh));
    return () => events.forEach(event => window.removeEventListener(event, refresh));
  }, [client, athleteId]);
  const name = athleteName || 'Atleta';
  const screen = progress.data as { recordes_recentes?: { exercicio: string; valor: number; unidade: string; data: string }[]; avaliacao_atual?: { score_atual?: number | null; data?: string | null } } | null;
  const record = screen?.recordes_recentes?.[0];
  const loading = athleteLoading || !!athleteId && (activity.isPending || progress.isPending || scores.loading);
  const error = athleteError || activity.isError || progress.isError || scores.error;
  const score = scores.status === 'available' ? scores.data?.sync.value : null;
  useEffect(() => {
    if (!loading && !error && params.get('template') === 'id_card') setAchievement({ contentType: 'id_card', kicker: 'MEU PERFIL', title: 'Meu perfil 9FIT', subtitle: name });
  }, [loading, error, params, name]);
  const milestone = workoutMilestone(activity.data?.total);
  const templates = [
    { type: 'sync_score', label: 'SYNC', value: score == null ? null : `${score}%`, unlocked: false },
    { type: 'personal_record', label: 'Recorde', value: record ? `${record.valor} ${record.unidade || ''}`.trim() : null, unlocked: false },
    // Marco do roadmap é 10 no histórico: abaixo disso é progresso, não
    // conquista desbloqueada. Valor é só o número; o título não se repete.
    { type: 'workout_completed', label: milestone?.reached ? milestone.label : 'Treinos', value: activity.data?.total ? `${activity.data.total}` : null, unlocked: milestone?.reached ?? false },
    { type: 'weekly_recap', label: 'Semana', value: activity.data?.week ? `${activity.data.week}` : null, unlocked: false },
    { type: 'assessment_completed', label: 'Avaliação', value: screen?.avaliacao_atual?.score_atual == null ? null : `${screen.avaliacao_atual.score_atual}`, unlocked: false },
  ] as const;
  return <div className="min-h-screen bg-background pb-28 p-5">
    <h1 className="font-serif italic text-4xl">Compartilhar</h1>
    {loading ? <Loader2 className="mt-8 animate-spin" /> : error ? <div role="alert" className="mt-6"><p>Não foi possível confirmar seus dados para compartilhar.</p><button onClick={() => { void activity.refetch(); void progress.refetch(); void scores.refresh(); }}>Tentar novamente</button></div> : <>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {templates.map(template => {
          return (
            <button 
              key={template.type} 
              type="button" 
              disabled={template.value === null} 
              onClick={() => setAchievement({ contentType: template.type, kicker: template.unlocked ? 'CONQUISTA' : 'NINE', title: template.label, value: template.value!, subtitle: name, unlocked: template.unlocked })} 
              className="group relative border-t border-white/10 py-6 text-left transition-colors disabled:opacity-40"
            >
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-primary">{template.label}</p>
              <p className="mt-2 font-serif italic text-6xl leading-none text-foreground">
                {template.value ?? '—'}
              </p>
              {template.value === null && <p className="mt-2 text-xs text-muted-foreground">Sem registro</p>}
            </button>
          );
        })}
      </div>
    </>}
    <AchievementShareSheet achievement={achievement} onClose={() => setAchievement(null)} /><BottomNavigation />
  </div>;
}
