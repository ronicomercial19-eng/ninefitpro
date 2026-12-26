import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAthleteModalities } from '@/hooks/useAthleteModalities';
import { MODALITIES, ModalityStage } from '@/components/9fit/ModalityStage';

const modules = [
  { key: 'train', label: 'Hoje', to: '/9fit/train' },
  { key: 'semana', label: 'Semana', to: '/9fit/train?tab=semana' },
  { key: 'protocol', label: 'Protocolo', to: '/9fit/protocolo' },
  { key: 'healthflix', label: 'Streaming', to: '/9fit/healthflix' },
  { key: 'quick', label: 'Treino rápido', to: '/9fit/train?quick=1' },
  { key: 'move', label: 'Corrida GPS', to: '/9fit/move' },
];

/**
 * Chips roláveis: nenhum módulo fica escondido atrás de dropdown/setas.
 * Módulos navegam; modalidades trocam o conteúdo na mesma tela.
 */
export function TrainModuleNav({ active, onQuick }: { active: string; onQuick?: () => void }) {
  const navigate = useNavigate();
  const assigned = useAthleteModalities();
  // ?modalidades=preview mostra todas com dados de exemplo, para revisar o visual.
  const preview = new URLSearchParams(window.location.search).get('modalidades') === 'preview';
  // Só a aba Treino troca de conteúdo no lugar (lá existe o #train-session).
  const inline = active === 'train' || active === 'semana';
  const keys = !inline ? [] : preview ? Object.keys(MODALITIES) : assigned.map(m => m.key).filter(k => k in MODALITIES);
  const [selected, setSelected] = useState<string | null>(null);
  const extras = keys.map(key => ({ key, label: MODALITIES[key].name, to: '' }));
  // Modalidades entram depois de Hoje e Semana.
  const items = [...modules.slice(0, 2), ...extras, ...modules.slice(2)];
  const current = selected ?? active;
  const listRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    // Rola só a faixa de chips (nunca a página) até o módulo ativo.
    const list = listRef.current, chip = activeRef.current;
    if (list && chip) list.scrollLeft = chip.offsetLeft - (list.clientWidth - chip.clientWidth) / 2;
  }, [current]);
  function select(module: (typeof items)[number]) {
    if (module.key in MODALITIES) { setSelected(module.key); return; }
    setSelected(null);
    if (module.key === 'quick' && onQuick) onQuick(); else if (module.key !== active) navigate(module.to);
  }
  return <nav aria-label="Módulos do Treino" className="mb-5">
    <div ref={listRef} className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map(item => {
        const isActive = item.key === current;
        return <button
          type="button"
          key={item.key}
          ref={isActive ? activeRef : undefined}
          aria-current={isActive ? 'page' : undefined}
          onClick={() => select(item)}
          className={isActive
            ? 'min-h-12 shrink-0 rounded-full border border-primary bg-primary px-4 text-sm font-semibold text-primary-foreground'
            : 'min-h-12 shrink-0 rounded-full border border-white/10 bg-card px-4 text-sm font-medium text-white/70 hover:border-primary/40 hover:text-white'}
        >{item.label}</button>;
      })}
    </div>
    {selected && <>
      {/* Esconde o conteúdo de musculação enquanto outra modalidade está aberta. */}
      <style>{'#train-session ~ * { display: none !important; }'}</style>
      <ModalityStage modality={selected} session={preview ? MODALITIES[selected].sample : undefined} />
    </>}
  </nav>;
}
