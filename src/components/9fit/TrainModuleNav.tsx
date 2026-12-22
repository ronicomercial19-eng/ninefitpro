import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const modules = [
  { key: 'train', label: 'Hoje', to: '/9fit/train' },
  { key: 'semana', label: 'Semana', to: '/9fit/train?tab=semana' },
  { key: 'protocol', label: 'Protocolo', to: '/9fit/protocolo' },
  { key: 'healthflix', label: 'Streaming', to: '/9fit/healthflix' },
  { key: 'quick', label: 'Treino rápido', to: '/9fit/train?quick=1' },
  { key: 'move', label: 'Corrida GPS', to: '/9fit/move' },
];
export function TrainModuleNav({ active, onQuick }: { active: string; onQuick?: () => void }) {
  const navigate = useNavigate(), [open, setOpen] = useState(false);
  const index = Math.max(0, modules.findIndex(item => item.key === active));
  function select(next: number) {
    const module = modules[(next + modules.length) % modules.length];
    setOpen(false);
    if (module.key === 'quick' && onQuick) onQuick(); else navigate(module.to);
  }
  return <nav className="relative z-20 mb-5" aria-label="Módulos do Treino" onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>
    <div className="grid grid-cols-[48px_1fr_48px] items-center rounded-full border border-white/10 bg-[#151719] text-white">
      <button type="button" aria-label="Módulo anterior" onClick={() => select(index - 1)} className="grid min-h-12 place-items-center rounded-full text-white/60"><ChevronLeft size={18} /></button>
      <button type="button" aria-expanded={open} aria-controls="train-module-options" onClick={() => setOpen(!open)} className="flex min-h-12 items-center justify-center gap-2 text-sm font-semibold">{modules[index].label}<ChevronDown size={15} aria-hidden="true" /></button>
      <button type="button" aria-label="Próximo módulo" onClick={() => select(index + 1)} className="grid min-h-12 place-items-center rounded-full text-white/60"><ChevronRight size={18} /></button>
    </div>
    {open && <div id="train-module-options" className="absolute inset-x-0 top-full mt-2 rounded-2xl border border-white/15 bg-[#151719] p-2 shadow-xl">{modules.map((item, i) => <button type="button" key={item.key} aria-current={i === index ? 'page' : undefined} onClick={() => select(i)} className="flex min-h-12 w-full items-center justify-between rounded-xl px-4 text-left text-sm text-white hover:bg-white/10">{item.label}{i === index && <Check size={15} className="text-[#ef7a45]" aria-hidden="true" />}</button>)}</div>}
  </nav>;
}
