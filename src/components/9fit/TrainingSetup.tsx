import { useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useAthleteId } from '@/hooks/useAthleteId';
import { supabase } from '@/integrations/supabase/client';
import { businessDate } from '@/services/dailyContextRules';
import { withTimeout } from '@/lib/withTimeout';
import type { AppOnboardingState } from '@/lib/appOnboarding';
import { Button } from '@/components/ui/button';

export function RequireOnboarding({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { athleteId, error, retry } = useAthleteId();
  const state = useQuery({
    queryKey: ['app-onboarding', user?.id],
    enabled: !!athleteId,
    staleTime: 30000,
    retry: 1,
    queryFn: async () => {
      const result = await withTimeout(supabase.rpc('fn_get_app_onboarding' as never));
      if (result.error || !result.data) throw new Error('onboarding');
      return result.data as AppOnboardingState;
    },
  });
  if (error || state.isError) return <Button onClick={() => error ? retry() : state.refetch()}>
    Não foi possível conferir sua ficha. Tentar novamente
  </Button>;
  if (!athleteId || !state.data) return <p role="status">Conferindo sua ficha…</p>;
  const record = state.data.onboarding as ({ athlete_id?: string; completed_at: string | null } | null);
  if (!record?.completed_at || (record.athlete_id && record.athlete_id !== athleteId))
    return <Navigate replace to="/9fit/ativacao?mode=full" />;
  return <>{children}</>;
}

export function Modality() {
  const { athleteId } = useAthleteId();
  const client = useQueryClient();
  const queryKey = ['training-modality', athleteId];
  const options = useQuery({
    queryKey, enabled: !!athleteId,
    queryFn: async () => {
      const [catalog, athlete] = await withTimeout(Promise.all([
        supabase.from('training_modalities' as never).select('id,name').order('name'),
        supabase.from('athletes').select('training_modality').eq('id', athleteId!).single(),
      ]));
      if (catalog.error || athlete.error || !athlete.data) throw new Error('unavailable');
      return {
        items: catalog.data as unknown as { id: string; name: string }[],
        value: (athlete.data as unknown as { training_modality: string | null }).training_modality,
      };
    },
  });
  const save = useMutation({
    mutationKey: queryKey,
    mutationFn: async (value: string) => {
      const { data, error } = await withTimeout(supabase.rpc('fn_definir_modalidade_treino' as never,
        { p_athlete_id: athleteId, p_modality: value || null } as never));
      if (error || !(data as { success: boolean } | null)?.success) throw new Error('modality');
      return value;
    },
    onSuccess: value => {
      client.setQueryData(queryKey, { ...options.data, value });
      void client.invalidateQueries({ queryKey });
    },
  });
  if (options.isError) return <button type="button" onClick={() => options.refetch()}>Recarregar modalidades</button>;
  if (!options.data) return null;
  return <label className="mb-4 block text-sm">Modalidade de treino (opcional)
    <select className="mt-2 w-full rounded-xl border bg-background p-3"
      disabled={save.isPending} value={options.data.value ?? ''}
      onChange={event => save.mutate(event.target.value)}>
      <option value="">Sem preferência</option>
      {options.data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
    <span role="status">{save.isPending ? 'Salvando…' : save.isError ? 'Não foi possível salvar. Escolha novamente.' : 'A escolha é salva automaticamente na sua ficha.'}</span>
  </label>;
}

export function TrainingSync() {
  const { athleteId } = useAthleteId();
  return athleteId ? <SyncButton key={athleteId} id={athleteId} /> : null;
}

function SyncButton({ id }: { id: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function sync() {
    setBusy(true);
    let saved = false;
    try {
      const score = await withTimeout(supabase.rpc('calcular_sync_score_real', { p_athlete_id: id }));
      if (score.error || score.data == null) throw new Error('sync');
      saved = true;
      window.dispatchEvent(new Event('9fit:sync_updated'));
      const result = await withTimeout(supabase.rpc('fn_garantir_treino_do_dia' as never,
        { p_athlete_id: id, p_data: businessDate() } as never));
      const status = (result.data as { status?: string } | null)?.status;
      if (result.error || !status) throw new Error('workout');
      window.dispatchEvent(new CustomEvent('9fit:workout-updated', { detail: { syncedAthlete: id, status } }));
      setMessage(status === 'precisa_onboarding_e_sync'
        ? 'Sync salvo. Confira os dados da sua ficha para gerar o treino.'
        : 'Sync salvo. Consulte o treino de hoje na aba Treino.');
    } catch {
      setMessage(saved ? 'Sync salvo. Abra Treino para tentar carregar a sessão.' : 'Não foi possível confirmar o sync. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }
  return <div className="my-3 space-y-2">
    <Button type="button" variant="outline" disabled={busy} onClick={sync}>
      {busy ? 'Atualizando…' : 'Atualizar sync do treino de hoje'}
    </Button>
    <p role="status" className="text-sm">{message}</p>
  </div>;
}
