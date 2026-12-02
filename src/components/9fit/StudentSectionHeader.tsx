import type { ReactNode } from 'react';

export function StudentSectionHeader({
  kicker,
  title,
  description,
  actions,
  flush = false,
}: {
  kicker: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  flush?: boolean;
}) {
  return <header className={`relative z-10 border-b border-white/[0.08] pb-5 pt-6 sm:pt-8 ${flush ? 'px-0' : 'px-4'}`}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary shadow-[0_0_12px_hsl(var(--primary))]" />
          <p className="font-data text-[10px] font-bold uppercase tracking-[0.18em] text-primary">{kicker}</p>
        </div>
        <h1 className="mt-3 max-w-xl font-display text-[clamp(1.75rem,5vw,2.5rem)] font-bold leading-[1.08] tracking-tight text-foreground">{title}</h1>
        {description && <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </div>
  </header>;
}
