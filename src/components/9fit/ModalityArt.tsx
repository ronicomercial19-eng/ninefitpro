/** Ilustração própria de cada prática; decorativa, sem dados. */
export function ModalityArt({ modality }: { modality: string }) {
  if (modality === 'yoga') return (
    <svg viewBox="0 0 320 240" role="img" aria-label="Mandala de respiração" className="mx-auto my-4 w-full">
      {[0, 30, 60, 90, 120, 150].map(a => <ellipse key={a} cx="160" cy="120" rx="30" ry="115" fill="none" stroke="#F2C9A0" opacity=".5" transform={`rotate(${a} 160 120)`} />)}
      <circle cx="160" cy="120" r="70" fill="#3B2150" />
      <circle cx="160" cy="120" r="48" fill="#B86A5C" className="motion-safe:animate-pulse" />
    </svg>
  );
  if (modality === 'pilates') return (
    <svg viewBox="0 0 320 200" role="img" aria-label="Reformer visto de cima" className="my-4 w-full" fill="none" stroke="#1F3FBF" strokeWidth="2">
      <rect x="20" y="40" width="280" height="120" rx="6" />
      <path d="M20 58H300M20 142H300M55 30V170" />
      <rect x="135" y="50" width="105" height="100" rx="10" fill="#E4E9FA" />
      {[75, 90].map(y => <path key={y} d={`M55 ${y}l8-6 10 12 10-12 10 12 10-12 10 12 10-12 12 6`} />)}
      {[110, 125].map(y => <path key={y} d={`M55 ${y}H135`} opacity=".3" />)}
    </svg>
  );
  return null;
}
