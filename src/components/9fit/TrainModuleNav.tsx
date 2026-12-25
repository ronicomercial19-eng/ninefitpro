import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAthleteModalities } from '@/hooks/useAthleteModalities';

const modules = [
  { key: 'train', label: 'Hoje', to: '/9fit/train' },
  { key: 'semana', label: 'Semana', to: '/9fit/train?tab=semana' },
  { key: 'protocol', label: 'Protocolo', to: '/9fit/protocolo' },
  { key: 'healthflix', label: 'Streaming', to: '/9fit/healthflix' },
  { key: 'quick', label: 'Treino rápido', to: '/9fit/train?quick=1' },
  { key: 'move', label: 'Corrida GPS', to: '/9fit/move' },
];

/**
 * Chips roláveis com os 6 módulos visíveis: nenhum fica escondido atrás
 * de dropdown/setas. O ativo vem destacado e rola para a vista; tocar
 * num chip navega em 1 toque (Treino rápido preserva o onQuick).
 */
export function TrainModuleNav({ active, onQuick }: { active: string; onQuick?: () => void }) {
  const navigate = useNavigate();
  const extras = useAthleteModalities().map(m => ({ key: m.key, label: m.name, to: m.route }));
  // Modalidades do aluno entram depois de Hoje e Semana.
  const items = [...modules.slice(0, 2), ...extras, ...modules.slice(2)];
  const listRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    // Rola só a faixa de chips (nunca a página) até o módulo ativo.
    const list = listRef.current, chip = activeRef.current;
    if (list && chip) list.scrollLeft = chip.offsetLeft - (list.clientWidth - chip.clientWidth) / 2;
  }, [active]);
  function select(module: (typeof items)[number]) {
    if (module.key === 'quick' && onQuick) onQuick(); else navigate(module.to);
  }
  return <nav aria-label="Módulos do Treino" className="mb-5">
    <div ref={listRef} className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map(item => {
        const isActive = item.key === active;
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
  </nav>;
}
