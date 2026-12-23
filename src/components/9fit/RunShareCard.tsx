import { projectRoute } from '@/lib/projectRoute';
import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import { Camera, Download, Share2 } from 'lucide-react';
import { toast } from 'sonner';

export type ShareLatLng = { lat: number; lng: number };

const CARD_W = 1080;
const CARD_H = 1350;
const ORANGE = '#E8571A';
const GELO = '#F2F0EC';
const CHAMPANHE = '#C9A86A';
const ROUTE_W = 900;
const ROUTE_H = 560;

const clock = (total: number) => {
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = Math.floor(total % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

interface CardProps {
  path: ShareLatLng[];
  distanceKm: number;
  timeLabel: string;
  paceLabel: string;
  dateLabel: string;
  photoUrl?: string | null;
}

/** Card 4:5 (1080×1350) para Instagram: mínimo, números grandes, trajeto ou foto de fundo. */
export const RunShareCard = forwardRef<HTMLDivElement, CardProps>(function RunShareCard(
  { path, distanceKm, timeLabel, paceLabel, dateLabel, photoUrl },
  ref,
) {
  const points = useMemo(() => projectRoute(path, ROUTE_W, ROUTE_H), [path]);
  const polyline = points?.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const last = points?.[points.length - 1];
  const first = points?.[0];
  const distance = distanceKm.toFixed(2).replace('.', ',');
  const stat = (value: string, label: string) => (
    <div>
      <div style={{ fontSize: 64, fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: 'italic', lineHeight: 1.05, color: GELO }}>{value}</div>
      <div style={{ fontSize: 30, color: '#B4B4BC', marginTop: 6 }}>{label}</div>
    </div>
  );
  return (
    <div ref={ref} style={{ width: CARD_W, height: CARD_H, position: 'relative', overflow: 'hidden', background: '#0B0B0C', color: GELO, fontFamily: 'Inter, system-ui, sans-serif' }}>
      {photoUrl && (
        <>
          <img src={photoUrl} alt="" crossOrigin="anonymous" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(11,11,14,.55)' }} />
        </>
      )}
      <div style={{ position: 'relative', height: '100%', boxSizing: 'border-box', padding: '84px 90px', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 34, fontWeight: 800, letterSpacing: '.16em' }}>
          <span>NINE<span style={{ color: ORANGE }}>.</span></span>
          <span style={{ color: '#B4B4BC' }}>{dateLabel}</span>
        </div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {points && polyline ? (
            <svg width={ROUTE_W} height={ROUTE_H} viewBox={`0 0 ${ROUTE_W} ${ROUTE_H}`} aria-hidden="true">
              <polyline points={polyline} fill="none" stroke={ORANGE} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" />
              {first && <circle cx={first.x} cy={first.y} r={14} fill="#F4F4F5" />}
              {last && <circle cx={last.x} cy={last.y} r={17} fill={ORANGE} stroke="#F4F4F5" strokeWidth={7} />}
            </svg>
          ) : (
            <span style={{ fontSize: 32, color: '#B4B4BC' }}>Trajeto indisponível</span>
          )}
        </div>
        <div style={{ fontSize: 300, fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: 'italic', fontWeight: 400, lineHeight: 1, color: GELO }}>
          {distance}
          <span style={{ fontSize: 84, color: CHAMPANHE, marginLeft: 18 }}>km</span>
        </div>
        <div style={{ display: 'flex', gap: 90, marginTop: 40 }}>
          {stat(timeLabel, 'tempo')}
          {stat(paceLabel, 'ritmo médio /km')}
        </div>
      </div>
    </div>
  );
});

interface SheetProps {
  path: ShareLatLng[];
  distanceKm: number;
  seconds: number;
  recordedAt?: string | Date | null;
}

/** Pré-visualização + ações de compartilhar/salvar o card da corrida. */
export function RunShareSheet({ path, distanceKm, seconds, recordedAt }: SheetProps) {
  const [mode, setMode] = useState<'route' | 'photo'>('route');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const captureRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);

  const timeLabel = clock(seconds);
  const paceSeconds = distanceKm > 0 && seconds > 0 ? seconds / distanceKm : null;
  const paceLabel = paceSeconds === null ? '—' : `${Math.floor(paceSeconds / 60)}:${String(Math.round(paceSeconds % 60) % 60).padStart(2, '0')}`;
  const dateLabel = (recordedAt ? new Date(recordedAt) : new Date())
    .toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/\./g, '').toUpperCase();
  const activePhoto = mode === 'photo' ? photoUrl : null;
  const cardProps = { path, distanceKm, timeLabel, paceLabel, dateLabel, photoUrl: activePhoto };

  const makeFile = async () => {
    const node = captureRef.current;
    if (!node) return null;
    const canvas = await html2canvas(node, { backgroundColor: '#0B0B0E', scale: 1, useCORS: true, logging: false });
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    return blob ? new File([blob], '9fit-corrida.png', { type: 'image/png' }) : null;
  };

  const download = (file: File) => {
    const url = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = file.name;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const run = async (action: 'share' | 'save') => {
    if (busy) return;
    setBusy(true);
    try {
      const file = await makeFile();
      if (!file) throw new Error('card_failed');
      if (action === 'share' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: '9FIT · Corrida' });
      } else {
        download(file);
        toast.success(action === 'share' ? 'Seu aparelho não abre o compartilhamento: a imagem foi salva.' : 'Imagem salva.');
      }
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') toast.error('Não foi possível gerar o card. Tente de novo.');
    } finally {
      setBusy(false);
    }
  };

  const onPhoto = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error('Escolha um arquivo de imagem.'); return; }
    setPhotoUrl(URL.createObjectURL(file));
    setMode('photo');
  };

  const segment = (value: 'route' | 'photo', label: string) => (
    <button
      type="button"
      aria-pressed={mode === value}
      onClick={() => (value === 'photo' && !photoUrl ? fileRef.current?.click() : setMode(value))}
      className={`min-h-11 flex-1 rounded-xl px-4 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${mode === value ? 'bg-primary text-primary-foreground' : 'bg-white/5 text-neutral-300'}`}
    >
      {label}
    </button>
  );

  return (
    <section aria-label="Card para compartilhar" className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex gap-2" role="group" aria-label="Fundo do card">
        {segment('route', 'Trajeto')}
        {segment('photo', 'Foto')}
      </div>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPhoto} aria-label="Escolher foto para o card" />
      <div className="mx-auto overflow-hidden rounded-2xl border border-white/10" style={{ width: 300, height: 375 }}>
        <div style={{ width: CARD_W, height: CARD_H, transform: `scale(${300 / CARD_W})`, transformOrigin: 'top left' }}>
          <RunShareCard {...cardProps} />
        </div>
      </div>
      {mode === 'photo' && photoUrl && (
        <button type="button" onClick={() => fileRef.current?.click()} className="mx-auto flex min-h-11 items-center gap-2 text-sm text-primary">
          <Camera className="h-4 w-4" aria-hidden="true" /> Trocar foto
        </button>
      )}
      <p className="text-center text-xs text-neutral-400">Foto só no seu aparelho.</p>
      <button type="button" disabled={busy} onClick={() => void run('share')} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 font-bold text-primary-foreground disabled:opacity-50">
        <Share2 className="h-4 w-4" aria-hidden="true" /> {busy ? 'Gerando…' : 'Compartilhar no Instagram'}
      </button>
      <button type="button" disabled={busy} onClick={() => void run('save')} className="mx-auto flex min-h-11 items-center gap-2 px-4 text-sm text-neutral-300 underline underline-offset-4 disabled:opacity-50">
        <Download className="h-4 w-4" aria-hidden="true" /> Salvar imagem
      </button>
      <div aria-hidden="true" style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
        <RunShareCard ref={captureRef} {...cardProps} />
      </div>
    </section>
  );
}
