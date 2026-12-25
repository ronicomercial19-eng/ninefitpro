import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAthleteId } from '@/hooks/useAthleteId';

export interface AthleteModality { key: string; name: string; route: string }

/** Modalidades extras do aluno. Sem a migração ou em erro, devolve lista vazia. */
export function useAthleteModalities(): AthleteModality[] {
  const { athleteId } = useAthleteId();
  const { data } = useQuery({
    queryKey: ['athlete-modalities', athleteId],
    enabled: !!athleteId,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('athlete_modalities' as any)
        .select('modality_key, modalities(name, status, config, sort_order)')
        .eq('athlete_id', athleteId!);
      if (error) return [];
      return ((data ?? []) as any[])
        // Só aparece quem já está ativa e tem tela: nada de botão sem destino.
        .filter(row => row.modalities?.status === 'active' && typeof row.modalities.config?.route === 'string'
          && /^\/9fit\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(row.modalities.config.route))
        .sort((a, b) => a.modalities.sort_order - b.modalities.sort_order)
        .map(row => ({ key: row.modality_key, name: row.modalities.name, route: row.modalities.config.route }));
    },
  });
  return data ?? [];
}
