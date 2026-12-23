import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

/**
 * Card de ação SÓ da aba Perfil (pedido Roni 23/dez): cada componente
 * ganha banner dentro do quadrado no universo NINE — preto/gelo/laranja,
 * editorial, gravura/serifada sutil — sem virar lista genérica.
 * Composição CSS/SVG leve, sem imagem externa e sem foto de pessoa.
 * Tokens existentes (--background/--foreground/--primary); nenhuma
 * paleta nova é definida aqui (encosto PR hsl(var(--neural))).
 * Ordem preservada: nome → estado → ação.
 */
const SERIF = "Georgia, 'Times New Roman', Times, serif";

/** Motivos de gravura determinísticos por posição; só traço, sem asset. */
function BannerMotif({ variant }: { variant: number }) {
  const stroke = "hsl(var(--foreground) / 0.16)";
  const accent = "hsl(var(--primary) / 0.85)";
  switch (variant % 4) {
    case 0: // arcos concêntricos
      return (
        <svg viewBox="0 0 320 96" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" className="absolute inset-0 h-full w-full">
          {[18, 38, 58, 78].map((r) => (
            <circle key={r} cx="292" cy="96" r={r} fill="none" stroke={stroke} strokeWidth="1" />
          ))}
          <circle cx="292" cy="96" r="5" fill={accent} />
          <line x1="0" y1="95" x2="320" y2="95" stroke={accent} strokeWidth="1.5" />
        </svg>
      );
    case 1: // hachura diagonal de gravura
      return (
        <svg viewBox="0 0 320 96" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" className="absolute inset-0 h-full w-full">
          {Array.from({ length: 14 }, (_, i) => (
            <line key={i} x1={150 + i * 14} y1="96" x2={196 + i * 14} y2="0" stroke={stroke} strokeWidth="1" />
          ))}
          <line x1="0" y1="95" x2="320" y2="95" stroke={accent} strokeWidth="1.5" />
        </svg>
      );
    case 2: // grade editorial + ponto de impulso
      return (
        <svg viewBox="0 0 320 96" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" className="absolute inset-0 h-full w-full">
          {Array.from({ length: 6 }, (_, i) => (
            <line key={`v${i}`} x1={170 + i * 28} y1="0" x2={170 + i * 28} y2="96" stroke={stroke} strokeWidth="1" />
          ))}
          {Array.from({ length: 3 }, (_, i) => (
            <line key={`h${i}`} x1="160" y1={24 + i * 24} x2="320" y2={24 + i * 24} stroke={stroke} strokeWidth="1" />
          ))}
          <circle cx="282" cy="48" r="5" fill={accent} />
          <line x1="0" y1="95" x2="320" y2="95" stroke={accent} strokeWidth="1.5" />
        </svg>
      );
    default: // curva de jornada
      return (
        <svg viewBox="0 0 320 96" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full">
          <path d="M0 82 C 70 82, 110 30, 180 38 S 280 18, 320 12" fill="none" stroke={stroke} strokeWidth="1" />
          <path d="M0 92 C 80 92, 130 48, 200 54 S 290 34, 320 28" fill="none" stroke={accent} strokeWidth="1.5" />
          <circle cx="200" cy="54" r="4" fill={accent} />
        </svg>
      );
  }
}

export function ProfileUniverseCard({
  icon: Icon,
  title,
  description,
  to,
  onClick,
  index = 0,
  kicker = "NINE / PERFIL",
}: {
  icon: LucideIcon;
  title: string;
  /** Estado: o que este item é / como está, em uma linha honesta. */
  description: string;
  to?: string;
  onClick?: () => void;
  index?: number;
  kicker?: string;
}) {
  const className =
    "group block min-w-0 overflow-hidden rounded-2xl border border-white/[0.12] bg-[linear-gradient(160deg,rgba(255,255,255,0.04),transparent_55%)] text-left shadow-[0_16px_40px_rgba(0,0,0,0.45)] transition-colors hover:border-[hsl(var(--champagne))]/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";
  const content = (
    <>
      {/* Banner dentro do quadrado: preto, gelo, laranja, serifada sutil. */}
      <span
        aria-hidden="true"
        className="relative block h-20 overflow-hidden border-b border-[hsl(var(--champagne))]/25 bg-[hsl(var(--background))]"
      >
        <BannerMotif variant={index} />
        <span className="absolute left-4 top-3 text-[9px] font-semibold uppercase tracking-[0.22em] text-primary">
          {kicker}
        </span>
        <span
          className="absolute bottom-2 left-4 text-4xl leading-none text-[hsl(var(--foreground)/0.92)]"
          style={{ fontFamily: SERIF, fontStyle: "italic" }}
        >
          {String(index + 1).padStart(2, "0")}
        </span>
        <span className="absolute bottom-3 right-4 grid size-9 place-items-center rounded-full border border-primary/30 bg-primary/[0.08] text-primary">
          <Icon size={17} />
        </span>
      </span>
      {/* nome → estado → ação */}
      <span className="block p-4 sm:p-5">
        <span className="block text-sm font-semibold text-foreground">{title}</span>
        <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
          {description}
        </span>
        <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
          Abrir
          <ArrowUpRight
            size={14}
            className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            aria-hidden="true"
          />
        </span>
      </span>
    </>
  );
  return to ? (
    <Link className={className} to={to}>
      {content}
    </Link>
  ) : (
    <button type="button" className={`${className} w-full`} onClick={onClick}>
      {content}
    </button>
  );
}
