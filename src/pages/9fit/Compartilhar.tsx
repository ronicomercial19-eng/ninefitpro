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
  // Edição Cards 1: papel gelo, jornal premium — eyebrow, número-herói pulsante,
  // provas em hairline, rodapé "Segue." Sem registro sussurra (só "—").
  const proof = {
    recorde: record ? { label: 'RECORDE', value: `${record.exercicio} · ${record.valor} ${record.unidade || ''}`.trim() } : null,
    historico: activity.data?.total ? { label: 'HISTÓRICO', value: `${activity.data.total} treinos` } : null,
    semana: activity.data?.week ? { label: 'SEMANA', value: `${activity.data.week} treinos` } : null,
    sync: score == null ? null : { label: 'SYNC', value: `${score}%` },
  };
  const templates = [
    { type: 'sync_score', label: 'SYNC', section: 'SYNC', value: score == null ? null : `${score}%`, unlocked: false, proofs: [proof.recorde, proof.historico] },
    { type: 'personal_record', label: 'Recorde', section: 'RECORDE', value: record ? `${record.valor} ${record.unidade || ''}`.trim() : null, unlocked: false, proofs: [proof.historico, proof.semana] },
    // Marco do roadmap é 10 no histórico: abaixo disso é progresso, não
    // conquista desbloqueada. Valor é só o número; o título não se repete.
    { type: 'workout_completed', label: milestone?.reached ? milestone.label : 'Treinos', section: 'HISTÓRICO', value: activity.data?.total ? `${activity.data.total}` : null, unlocked: milestone?.reached ?? false, proofs: [proof.semana, proof.sync] },
    { type: 'weekly_recap', label: 'Semana', section: 'SEMANA', value: activity.data?.week ? `${activity.data.week}` : null, unlocked: false, proofs: [proof.sync, proof.historico] },
    { type: 'assessment_completed', label: 'Avaliação', section: 'AVALIAÇÃO', value: screen?.avaliacao_atual?.score_atual == null ? null : `${screen.avaliacao_atual.score_atual}`, unlocked: false, proofs: [proof.sync, proof.historico] },
  ] as const;
  return <div className="min-h-screen bg-background pb-28 p-5">
    <div className="flex items-baseline justify-between gap-4">
      <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-primary">NINE / Compartilhar</p>
      <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-champagne">Edição 01</p>
    </div>
    <h1 className="mt-3 font-serif italic text-4xl leading-tight">A prova, em números.</h1>
    {loading ? <Loader2 className="mt-8 animate-spin" /> : error ? <div role="alert" className="mt-6"><p>Não foi possível confirmar seus dados para compartilhar.</p><button onClick={() => { void activity.refetch(); void progress.refetch(); void scores.refresh(); }}>Tentar novamente</button></div> : <>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {templates.map((template, index) => {
          const empty = template.value === null;
          const hero = template.value?.match(/^(.*?)(%|\s\S+)?$/);
          return (
            <button
              key={template.type}
              type="button"
              disabled={empty}
              aria-label={empty ? `${template.label}: sem registro` : `Compartilhar ${template.label}: ${template.value}`}
              onClick={() => setAchievement({ contentType: template.type, kicker: template.unlocked ? 'CONQUISTA' : 'NINE', title: template.label, value: template.value!, subtitle: name, unlocked: template.unlocked })}
              className={`group relative flex min-h-60 flex-col overflow-hidden border border-[hsl(var(--ink)/0.15)] bg-paper p-6 text-left text-ink transition-colors disabled:cursor-default ${index === 0 ? 'sm:col-span-2' : ''}`}
            >
              <span aria-hidden="true" className="edition-nine pointer-events-none absolute -right-4 -top-10 select-none font-serif italic text-[11rem] leading-none">9</span>
              <span className="relative flex items-baseline justify-between gap-4">
                <span className={`text-[10px] font-semibold uppercase tracking-[0.22em] ${empty ? 'text-[hsl(var(--ink)/0.4)]' : 'text-primary'}`}>NINE / {template.section}</span>
                <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-champagne">Edição 01</span>
              </span>
              <span className={`mt-6 font-serif italic mb-6 leading-none ${empty ? 'text-4xl text-muted-foreground/50' : index === 0 ? 'text-8xl text-foreground' : 'text-6xl text-foreground'}`}>
                {empty ? '—' : <>{hero?.[1]}<span className="text-[0.38em] not-italic text-primary">{hero?.[2] ?? ''}</span></>}
              </span>
              <span className="relative mb-6 block h-[3px] w-full bg-[hsl(var(--ink)/0.12)]">
                {!empty && <span className="edition-bar block h-full origin-left bg-primary" style={{ width: template.type === 'sync_score' && score != null ? `${Math.max(0, Math.min(100, score))}%` : '100%' }} />}
              </span>
              {!empty && template.proofs.some(Boolean) && (
                <span className="relative mb-6 block w-full">
                  {template.proofs.filter(Boolean).map((line) => (
                    <span key={line!.label} className="flex items-baseline justify-between gap-4 border-t border-[hsl(var(--ink)/0.15)] py-2 text-xs">
                      <span className="font-semibold uppercase tracking-[0.18em] text-[hsl(var(--ink)/0.55)]">{line!.label}</span>
                      <span className="text-right text-ink">{line!.value}</span>
                    </span>
                  ))}
                </span>
              )}
              <span className="relative mt-auto flex w-full items-baseline justify-between gap-4 border-t border-[hsl(var(--ink)/0.15)] pt-3">
                <span className="font-serif italic text-base text-ink">Segue.</span>
                <span className="font-serif italic text-sm text-[hsl(var(--ink)/0.7)]">Rony Napoleão</span>
              </span>
            </button>
          );
        })}
      </div>
    </>}
    <AchievementShareSheet achievement={achievement} onClose={() => setAchievement(null)} /><BottomNavigation />
  </div>;
}
