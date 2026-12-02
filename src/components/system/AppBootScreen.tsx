export function AppBootScreen({ message = 'Preparando sua experiência…', brand = true }: { message?: string; brand?: boolean }) {
  return (
    <div className="grid min-h-screen place-items-center bg-[#0a0b0c] px-6 text-[#f5f3ee]" role="status" aria-live="polite">
      <div className="w-full max-w-xs text-center">
        {brand && <span className="font-display text-2xl font-black tracking-tight">9<span className="text-[#ef7a45]">FIT</span> PRO</span>}
        <div className="mx-auto my-6 h-0.5 w-24 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-[#ef7a45] motion-reduce:animate-none" />
        </div>
        <p className="text-sm text-white/65">{message}</p>
      </div>
    </div>
  );
}
