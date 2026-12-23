import { useState } from 'react';
import { Film, Play } from 'lucide-react';
import type { HealthHome } from '@/lib/healthFlixHome';
import type { HealthVideo } from '@/lib/healthFlixCatalog';
import { facetLabel } from '@/services/catalogFilters';
import {
  HEALTHFLIX_ROW_PAGE,
  coverSources,
  hasMore,
  imageAttrs,
  nextVisible,
  windowLabel,
  windowSlice,
  type ImageSlot,
} from '@/lib/performanceWindow';

type CoverItem = { title: string; cover_hd_url?: string; cover_16x9_url?: string; cover_url?: string; thumbnail?: string | null };

/**
 * Capa no tamanho do slot (5.7): hero baixa HD e entra eager; card/fileira
 * baixam a fonte 16:9 (HD só como último fallback), lazy, com width/height/
 * sizes declarados pra não saltar layout nem baixar imagem maior que a tela.
 */
export function HealthCover({ item, eager = false, slot }: { item: CoverItem; eager?: boolean; slot?: ImageSlot }) {
  const effectiveSlot: ImageSlot = slot ?? (eager ? 'hero' : 'card');
  const sources = coverSources(item, effectiveSlot);
  const [failed, setFailed] = useState<string[]>([]);
  const source = sources.find(url => !failed.includes(url));
  const attrs = imageAttrs(effectiveSlot);
  return source
    ? <img src={source} alt="" width={attrs.width} height={attrs.height} sizes={attrs.sizes}
        loading={eager ? 'eager' : attrs.loading} decoding={attrs.decoding}
        className="h-full w-full object-cover" onError={() => setFailed(current => [...current, source])}/>
    : <div className="grid h-full w-full place-items-center bg-gradient-to-br from-primary/25 to-muted"><Film aria-hidden="true" size={36}/></div>;
}
function Progress({ value }: { value: unknown }) {
  const progress = Math.max(0, Math.min(100, Number(value) || 0));
  return progress > 0 ? <div className="h-1 w-full overflow-hidden rounded-full bg-white/20" role="progressbar" aria-label="Progresso do treino" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><div className="h-full bg-primary" style={{width: `${progress}%`}}/></div> : null;
}

/** Fileira monta uma página por vez (5.7); o resto entra no "Mostrar mais". */
function HealthRow({ row, onOpen }: { row: HealthHome['rows'][number]; onOpen: (item: HealthVideo) => void }) {
  const [visible, setVisible] = useState(HEALTHFLIX_ROW_PAGE);
  const items = windowSlice(row.items, visible);
  const label = windowLabel(row.items.length, visible);
  return <section aria-label={row.title}>
    <div className="mb-3 flex items-baseline justify-between gap-3 px-4">
      <h2 className="text-lg font-bold tracking-tight">{row.title}</h2>
      {label && <span className="text-[11px] text-muted-foreground">{label}</span>}
    </div>
    <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4">
      {items.map(item => <button type="button" key={item.external_id || item.id} onClick={() => onOpen(item)} className="group w-64 shrink-0 snap-start overflow-hidden rounded-2xl border border-white/10 bg-card text-left transition hover:border-primary/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        <div className="relative aspect-video overflow-hidden"><HealthCover item={item} slot="rail"/><span className="absolute bottom-2 right-2 rounded bg-black/80 px-2 py-1 text-[10px] text-white">{item.duration_label || item.duration}</span></div>
        <Progress value={item.progress_percent}/>
        <div className="p-3"><p className="break-words text-sm font-semibold">{item.title}</p><p className="mt-2 text-[10px] text-muted-foreground">{[facetLabel(item.modality || item.category),facetLabel(item.level_key || item.level)].filter(Boolean).join(' · ')}</p>{Number(item.progress_percent)>0&&<p className="mt-2 text-[10px] text-primary">{Number(item.progress_percent)>=100?'Concluído':`${Math.round(Number(item.progress_percent))}% assistido`}</p>}</div>
      </button>)}
      {hasMore(row.items.length, visible) && <button type="button"
        onClick={() => setVisible(current => nextVisible(row.items.length, current, HEALTHFLIX_ROW_PAGE))}
        className="w-32 shrink-0 snap-start rounded-2xl border border-primary/30 bg-primary/10 text-sm font-semibold text-primary">
        Mostrar mais
      </button>}
    </div>
  </section>;
}

export function HealthFlixHome({ home, onOpen }: { home: HealthHome; onOpen: (item: HealthVideo) => void }) {
  const hero = home.hero;
  return <div className="mb-8 space-y-7">
    {hero && <section className="relative mx-4 isolate min-h-80 overflow-hidden rounded-3xl border border-white/10 bg-muted sm:min-h-96" aria-label={hero.label}>
      <div className="absolute inset-0 -z-20"><HealthCover item={hero.item} eager slot="hero"/></div>
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black/95 via-black/65 to-black/10"/>
      <div className="max-w-xl p-6 sm:p-10">
        <p className="text-[10px] font-bold uppercase tracking-[.2em] text-orange-300">{hero.label}</p>
        <h2 className="mt-5 text-3xl font-bold leading-tight tracking-tight text-white sm:text-5xl">{hero.item.title}</h2>
        <p className="mt-4 text-xs text-white/80">{[hero.item.duration_label || hero.item.duration, facetLabel(hero.item.modality || hero.item.category), facetLabel(hero.item.level_key || hero.item.level)].filter(Boolean).join(' · ')}</p>
        {Number(hero.item.match_percent)>0 && <p className="mt-2 text-xs text-orange-200">{Math.min(100,Math.round(Number(hero.item.match_percent)))}% de afinidade com seu perfil</p>}
        <button type="button" onClick={() => onOpen(hero.item)} className="mt-6 inline-flex min-h-12 items-center gap-3 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"><Play size={18} fill="currentColor" aria-hidden="true"/>{hero.cta}</button>
        <div className="mt-5 max-w-xs"><Progress value={hero.item.progress_percent}/></div>
      </div>
    </section>}
    {home.rows.map(row => <HealthRow key={row.key} row={row} onOpen={onOpen}/>)}
  </div>;
}
