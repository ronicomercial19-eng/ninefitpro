import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { businessDate } from '@/services/dailyContextRules';
import { withTimeout } from '@/lib/withTimeout';

const environments = {
  academia_completa: 'Academia completa', academia_bairro: 'Academia de bairro',
  casa: 'Casa', outdoor: 'Ao ar livre', outro: 'Outro',
};
const equipment = {
  peso_livre: 'Pesos livres', cabo: 'Cabos', maquina_guiada: 'Máquinas guiadas', peso_corporal: 'Peso corporal',
};
const errors: Record<number, string> = {
  401: 'Entre novamente para analisar a foto.',
  402: 'Confira sua assinatura para usar o scanner.',
  422: 'Não identificamos a academia. Tente outra foto.',
  429: 'Sistema ocupado. Tente mais tarde.',
  502: 'A análise falhou. Tente novamente.',
};
type Scan = { environment: string; equipment_available: string[]; confidence: number | null; notes: string | null };
type Result = { success: boolean; error?: string; adaptado?: boolean; motivo?: string; trocados?: number; sem_substituto?: number };

function readImage(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reader.onabort = () => reject(new Error('image'));
    reader.readAsDataURL(file);
  });
}

export function GymSetup({ athleteId }: { athleteId: string }) {
  const [scan, setScan] = useState<Scan | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function analyze(file: File) {
    setScan(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 6 * 1024 * 1024 || !file.size)
      return setMessage('Use uma foto JPEG, PNG ou WebP de até 6 MB.');
    setBusy(true);
    setMessage('Analisando equipamentos…');
    try {
      const imageBase64 = await readImage(file);
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) return setMessage(errors[401]);
      const { data, error } = await withTimeout(supabase.functions.invoke('gym-scan', {
        headers: { Authorization: 'Bearer ' + session.session.access_token },
        body: { imageBase64 },
      }), 45000);
      if (error) return setMessage(errors[error.context?.status] ?? errors[502]);
      const result = data?.data ?? data;
      if (!result || !Object.keys(environments).includes(result.environment) ||
          !Array.isArray(result.equipment_available)) throw new Error('scan');
      setScan({
        environment: result.environment,
        equipment_available: Object.keys(equipment).filter(key => result.equipment_available.includes(key)),
        confidence: typeof result.confidence === 'number' ? result.confidence : null,
        notes: typeof result.notes === 'string' ? result.notes : null,
      });
      setMessage('');
    } catch {
      setMessage(errors[502]);
    } finally {
      setBusy(false);
    }
  }

  async function adapt(newScan?: Scan) {
    setBusy(true);
    setMessage('Atualizando…');
    let prefix = '';
    try {
      if (newScan) {
        const saved = await withTimeout(supabase.rpc('fn_registrar_contexto_treino' as never, {
          p_athlete_id: athleteId, p_environment: newScan.environment,
          p_equipment: newScan.equipment_available, p_source: 'foto',
          p_confidence: newScan.confidence, p_notes: newScan.notes,
        } as never));
        if (saved.error || !(saved.data as Result | null)?.success) throw new Error('context');
        setScan(null);
        prefix = 'Ambiente salvo. ';
      }
      const response = await withTimeout(supabase.rpc('fn_adaptar_treino_ao_contexto' as never,
        { p_athlete_id: athleteId, p_data: businessDate() } as never));
      const result = response.data as Result | null;
      if (response.error || !result) throw new Error('adapt');
      if (result.error === 'treino_ja_iniciado')
        return setMessage(prefix + 'O treino já começou e foi mantido.');
      if (!result.success) throw new Error('adapt');
      if (!result.adaptado) {
        const reasons: Record<string, string> = {
          sem_contexto: 'Confirme um ambiente primeiro.',
          sem_treino_do_dia: 'Ainda não há treino para hoje.',
          modalidade_variavel_nao_adaptada: 'Essa modalidade não permite troca de equipamentos.',
        };
        return setMessage(prefix + (reasons[result.motivo ?? ''] ?? 'Treino mantido.'));
      }
      setMessage(prefix + 'Exercícios trocados: ' + result.trocados + '. Sem substituto: ' + result.sem_substituto + '.');
      window.dispatchEvent(new Event('9fit:workout-updated'));
    } catch {
      setMessage(newScan && !prefix ? 'Não foi possível confirmar o registro do ambiente.'
        : prefix + 'Não foi possível confirmar a adaptação. Confira o treino antes de tentar novamente.');
    } finally {
      setBusy(false);
    }
  }

  return <details className="mx-4 mb-4 rounded-xl border p-4 text-sm">
    <summary className="cursor-pointer font-semibold">Adaptar treino aos equipamentos</summary>
    <fieldset disabled={busy} className="mt-4 space-y-3">
      <p>Envie uma foto dos equipamentos sem pessoas. Você poderá corrigir a análise antes de salvar.</p>
      <label className="block">Fotografar ou escolher imagem
        <input type="file" accept="image/jpeg,image/png,image/webp" className="mt-2 block w-full"
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void analyze(file);
          }} />
      </label>
      {scan ? <>
        <p>Sugestão da IA{scan.confidence != null && ' · Confiança ' + Math.round(scan.confidence * 100) + '%'}</p>
        {scan.notes && <p>{scan.notes}</p>}
        <label className="block">Ambiente
          <select className="block w-full rounded-lg border bg-background p-3" value={scan.environment}
            onChange={event => setScan({ ...scan, environment: event.target.value })}>
            {Object.entries(environments).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </select>
        </label>
        {Object.entries(equipment).map(([key, name]) => <label key={key} className="flex items-center gap-2">
          <input type="checkbox" checked={scan.equipment_available.includes(key)}
            onChange={event => setScan({ ...scan, equipment_available: event.target.checked
              ? [...scan.equipment_available, key] : scan.equipment_available.filter(item => item !== key) })} />
          {name}
        </label>)}
        <Button type="button" onClick={() => adapt(scan)}>Salvar e adaptar treino de hoje</Button>
        <Button type="button" variant="ghost" onClick={() => { setScan(null); setMessage(''); }}>Cancelar</Button>
      </> : <Button type="button" variant="outline" onClick={() => adapt()}>Adaptar com o ambiente salvo</Button>}
    </fieldset>
    <p role="status" className="mt-2">{message}</p>
  </details>;
}
