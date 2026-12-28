import { projectRoute } from '@/lib/projectRoute';
import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import { Camera, Download, Share2 } from 'lucide-react';
import { toast } from 'sonner';

export type ShareLatLng = { lat: number; lng: number };

const CARD_W = 1080;
const CARD_H = 1350;
const ORANGE = '#E8571A';
const GELO = '#090909'; // tinta sobre papel gelo
const PAPEL = '#EFE9DC';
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
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 40, borderTop: '1px solid rgba(9,9,9,0.15)', padding: '20px 0' }}>
      <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: '.18em', textTransform: 'uppercase', color: 'rgba(9,9,9,0.55)' }}>{label}</span>
      <span style={{ fontSize: 64, fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: 'italic', lineHeight: 1, color: GELO }}>{value}</span>
    </div>
  );
  return (
    <div ref={ref} style={{ width: CARD_W, height: CARD_H, position: 'relative', overflow: 'hidden', background: PAPEL, color: GELO, fontFamily: 'Inter, system-ui, sans-serif' }}>
      {photoUrl && (
        <>
          <img src={photoUrl} alt="" crossOrigin="anonymous" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(239,233,220,.78)' }} />
        </>
      )}
      <span aria-hidden="true" style={{ position: 'absolute', top: -160, right: -40, fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: 'italic', fontSize: 760, lineHeight: 1, color: 'transparent', WebkitTextStroke: '2px rgba(9,9,9,0.14)' }}>9</span>
      <div style={{ position: 'relative', height: '100%', boxSizing: 'border-box', padding: '84px 90px', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 28, fontWeight: 700, letterSpacing: '.22em', textTransform: 'uppercase' }}>
          <span style={{ color: ORANGE }}>NINE / Corrida</span>
          <span style={{ color: CHAMPANHE }}>Edição 01</span>
        </div>
        <div style={{ marginTop: 28, fontSize: 72, fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: 'italic', lineHeight: 1.05, color: GELO }}>
          A prova, em números.
        </div>
        <div style={{ marginTop: 16, fontSize: 28, letterSpacing: '.18em', color: 'rgba(9,9,9,0.55)' }}>{dateLabel}</div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {points && polyline ? (
            <svg width={ROUTE_W} height={ROUTE_H} viewBox={`0 0 ${ROUTE_W} ${ROUTE_H}`} aria-hidden="true">
              <polyline points={polyline} fill="none" stroke={ORANGE} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" />
              {first && <circle cx={first.x} cy={first.y} r={14} fill="#090909" />}
              {last && <circle cx={last.x} cy={last.y} r={17} fill={ORANGE} stroke="#EFE9DC" strokeWidth={7} />}
            </svg>
          ) : (
            <span style={{ fontSize: 32, color: 'rgba(9,9,9,0.55)' }}>Trajeto indisponível</span>
          )}
        </div>
        <div style={{ fontSize: 260, fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: 'italic', fontWeight: 400, lineHeight: 1, color: GELO }}>
          {distance}
          <span style={{ fontSize: 84, color: ORANGE, marginLeft: 18 }}>km</span>
        </div>
        <div style={{ marginTop: 28, height: 6, background: 'rgba(9,9,9,0.12)' }}>
          <div style={{ height: '100%', width: '100%', background: ORANGE }} />
        </div>
        <div style={{ marginTop: 12 }}>
          {stat(timeLabel, 'Tempo')}
          {stat(paceLabel, 'Ritmo /km')}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: '1px solid rgba(9,9,9,0.15)', paddingTop: 24, marginTop: 8 }}>
          <span style={{ fontSize: 40, fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: 'italic', color: GELO }}>Segue.</span>
          <span style={{ fontSize: 36, fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: 'italic', color: 'rgba(9,9,9,0.7)' }}>Rony Napoleão</span>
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

type PickedRun = { distanceKm: number; seconds: number; recordedAt: string };

/** Pré-visualização + ações de compartilhar/salvar o card da corrida. */
export function RunShareSheet(props: SheetProps) {
  const [mode, setMode] = useState<'route' | 'photo'>('route');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<PickedRun | null>(null);
  const captureRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);

  // Corrida tocada no gráfico de histórico substitui a atual no card.
  useEffect(() => {
    const onPick = (event: Event) => setPicked((event as CustomEvent<PickedRun>).detail);
    window.addEventListener('9fit:run-selected', onPick);
    return () => window.removeEventListener('9fit:run-selected', onPick);
  }, []);

  // Só a corrida recém-terminada tem trajeto em memória; o histórico não grava o caminho.
  const isCurrent = !picked || (!!props.recordedAt && new Date(picked.recordedAt).getTime() === new Date(props.recordedAt).getTime());
  const distanceKm = isCurrent ? props.distanceKm : picked.distanceKm;
  const seconds = isCurrent ? props.seconds : picked.seconds;
  const recordedAt = isCurrent ? props.recordedAt : picked.recordedAt;
  const noPath = useMemo<ShareLatLng[]>(() => [], []);
  const path = isCurrent ? props.path : noPath;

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
    const canvas = await html2canvas(node, { backgroundColor: '#EFE9DC', scale: 1, useCORS: true, logging: false });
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
