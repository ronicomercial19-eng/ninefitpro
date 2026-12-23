import { useId, useRef, useState } from "react";
import { Brain, ChevronLeft, ChevronRight, Droplets, Dumbbell, Utensils } from "lucide-react";
import { Button } from "@/components/ui/button";
import { coverageLabel, type CoverageRead } from "./hubQuickCoverage";
import {
  rhythmCarouselIndex,
  rhythmCategories,
  rhythmCurve,
  rhythmSelection,
  rhythmSeries,
  type RhythmEntry,
} from "./hubRhythm";

const pillars = {
  Água: { icon: Droplets, tone: "water", className: "hub-rhythm-water", unit: "ml", singular: "ml" },
  Nutrição: { icon: Utensils, tone: "nutrition", className: "hub-rhythm-nutrition", unit: "refeições", singular: "refeição" },
  Treino: { icon: Dumbbell, tone: "training", className: "hub-rhythm-training", unit: "sessões", singular: "sessão" },
  Mente: { icon: Brain, tone: "mind", className: "hub-rhythm-mind", unit: "pausas", singular: "pausa" },
};
const number = new Intl.NumberFormat("pt-BR");
const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" });

/**
 * Gráficos do Hub: UM por vez (pedido Roni 23/dez).
 * Seta lateral / clique no indicador / swipe / setas do teclado avançam
 * um a um (Água → Nutrição → Treino → Mente → volta). Sem grade 2x2:
 * o estado vazio honesto ("Sem registro") vive dentro do gráfico atual.
 */
export function HubRhythmCharts({ entries, endDate, selectedDate, onSelectDate, read }: {
  entries: readonly RhythmEntry[]; endDate: string; selectedDate: string;
  onSelectDate: (date: string) => void; read: CoverageRead;
}) {
  const id = useId().replace(/:/g, "");
  const total = rhythmCategories.length;
  const [index, setIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const go = (action: "next" | "previous" | number) =>
    setIndex((current) => rhythmCarouselIndex(current, total, action));

  const category = rhythmCategories[index];
  const { icon: Icon, tone, className, unit, singular } = pillars[category];
  const series = rhythmSeries(entries, category, endDate);
  const point = series.find((item) => item.date === selectedDate) ?? series[6];
  const days = series.filter((item) => item.records > 0).length;
  const weeklyTotal = series.reduce((sum, item) => sum + item.value, 0);
  const curve = rhythmCurve(series);
  const selectedIndex = series.findIndex((item) => item.date === selectedDate);
  const marker = curve.coordinates[selectedIndex];
  const gradientId = `${id}-${tone}`;

  return (
    <div
      className="hub-rhythm-carousel"
      role="region"
      aria-roledescription="carrossel"
      aria-label={`Gráficos da rotina, um por vez. ${category}, ${index + 1} de ${total}. Use as setas laterais para trocar de gráfico.`}
      tabIndex={0}
      onKeyDown={(event) => {
        // Só quando o foco está no carrossel; os botões de dia mantêm
        // ArrowLeft/ArrowRight para trocar de data dentro do gráfico.
        if (event.target !== event.currentTarget) return;
        if (event.key === "ArrowRight") { event.preventDefault(); go("next"); }
        else if (event.key === "ArrowLeft") { event.preventDefault(); go("previous"); }
        else if (event.key === "Home") { event.preventDefault(); go(0); }
        else if (event.key === "End") { event.preventDefault(); go(total - 1); }
      }}
      onTouchStart={(event) => { touchStartX.current = event.touches[0]?.clientX ?? null; }}
      onTouchEnd={(event) => {
        const start = touchStartX.current;
        touchStartX.current = null;
        const end = event.changedTouches[0]?.clientX;
        if (start == null || end == null) return;
        const delta = end - start;
        if (Math.abs(delta) < 48) return;
        go(delta < 0 ? "next" : "previous");
      }}
    >
      <div className="flex items-stretch gap-2">
        <button
          type="button"
          aria-label={`Gráfico anterior (${rhythmCategories[rhythmCarouselIndex(index, total, "previous")]})`}
          onClick={() => go("previous")}
          className="grid w-11 shrink-0 place-items-center self-center rounded-full border border-white/10 bg-white/[0.03] py-3 text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>

        <article
          key={category}
          className={`hub-rhythm-card ${className} min-w-0 flex-1`}
          aria-label={category}
          aria-busy={read === "loading"}
          aria-live="polite"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-3 font-semibold">
              <span className="hub-rhythm-icon"><Icon className="size-5" aria-hidden="true" /></span>
              <span>
                <span className="hub-rhythm-eyebrow" aria-hidden="true">Ritmo / 0{index + 1}</span>
                <span className="mt-1 block text-lg">{category}</span>
              </span>
            </h3>
            <span className="hub-rhythm-coverage" aria-label={coverageLabel(read, days)}>
              {read === "ready" ? `${days}/7 dias` : read === "loading" ? "Carregando…" : "Indisponível"}
            </span>
          </div>

          <div className="hub-rhythm-value" aria-live="polite" aria-atomic="true">
            <p className="text-xs text-muted-foreground">
              {selectedDate.split("-").reverse().join("/")}{selectedDate === endDate ? " · Hoje" : ""}
            </p>
            <p className="hub-rhythm-number">
              {read !== "ready" ? "—" : !point?.records ? "Sem registro" : (
                <>{number.format(point.value)} <span className="text-sm font-medium">{point.value === 1 ? singular : unit}</span></>
              )}
            </p>
            <p className="min-h-5 text-xs text-muted-foreground">
              {read === "loading"
                ? "Lendo seus registros"
                : read === "unavailable"
                ? "Não foi possível confirmar os dados"
                : category === "Treino" && point?.records
                ? `${point.records - point.selfReported} concluídas · ${point.selfReported} autorrelatadas`
                : !point?.records
                ? `Nenhum registro de ${category.toLowerCase()} neste dia. Seu próximo registro começa aqui.`
                : "Registros do dia selecionado"}
            </p>
          </div>

          <div className="hub-rhythm-plot">
            {read === "ready" ? (
              <svg viewBox="0 0 300 132" preserveAspectRatio="none" role="img" aria-label={`${category}: ${series.map((item) => `${item.date}: ${item.records ? `${item.value} ${unit}` : "sem registro"}`).join("; ")}`}>
                <defs>
                  <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                    <stop className="hub-rhythm-gradient-top" offset="0%" />
                    <stop className="hub-rhythm-gradient-bottom" offset="100%" />
                  </linearGradient>
                </defs>
                <path className="hub-rhythm-gridline" d="M12 24 H288 M12 68 H288" />
                <path className="hub-rhythm-baseline" d="M12 112 H288" />
                <path d={curve.area} fill={`url(#${gradientId})`} />
                <path className="hub-rhythm-line" vectorEffect="non-scaling-stroke" d={curve.line} />
                {marker && <line className="hub-rhythm-guide" x1={marker.x} x2={marker.x} y1="12" y2="124" />}
                {curve.coordinates.map((position, positionIndex) => (
                  <circle
                    key={positionIndex}
                    className={positionIndex === selectedIndex ? "hub-rhythm-dot selected" : "hub-rhythm-dot"}
                    cx={position.x}
                    cy={position.y}
                    r={positionIndex === selectedIndex ? 4 : 2}
                  />
                ))}
              </svg>
            ) : (
              <div className="hub-rhythm-placeholder">{read === "loading" ? "Carregando curva…" : "Curva indisponível"}</div>
            )}
          </div>

          <div className="grid grid-cols-7 gap-0" role="group" aria-label={`Selecionar dia · ${category}`}>
            {series.map((item) => (
              <Button
                key={item.date}
                variant="ghost"
                className="hub-rhythm-day"
                data-rhythm-day=""
                aria-label={`${category} · ${item.date.split("-").reverse().join("/")}`}
                aria-pressed={selectedDate === item.date}
                onClick={() => onSelectDate(item.date)}
                onKeyDown={(event) => {
                  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                  event.preventDefault();
                  event.stopPropagation();
                  const dates = series.map((day) => day.date);
                  const next = rhythmSelection(dates, item.date, event.key);
                  onSelectDate(next);
                  const group = event.currentTarget.parentElement;
                  group?.querySelectorAll<HTMLButtonElement>("button")[dates.indexOf(next)]?.focus();
                }}
              >
                <span className="hub-rhythm-weekday">{weekday.format(new Date(item.date + "T12:00:00Z")).replace(".", "")}</span>
                <span>{item.date.slice(8)}</span>
              </Button>
            ))}
          </div>

          <footer className="mt-3 flex flex-wrap items-center justify-between gap-1 border-t border-border/10 pt-3 text-xs text-muted-foreground">
            <span>
              <span className="hub-rhythm-eyebrow block">Últimos 7 dias</span>
              <span className="mt-1 block">Total semanal</span>
            </span>
            <strong className="hub-rhythm-accent text-base font-semibold tabular-nums">
              {read === "ready" ? `${number.format(weeklyTotal)} ${weeklyTotal === 1 ? singular : unit}` : "—"}
            </strong>
          </footer>
        </article>

        <button
          type="button"
          aria-label={`Próximo gráfico (${rhythmCategories[rhythmCarouselIndex(index, total, "next")]})`}
          onClick={() => go("next")}
          className="grid w-11 shrink-0 place-items-center self-center rounded-full border border-white/10 bg-white/[0.03] py-3 text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3 flex items-center justify-center gap-2">
        <span className="text-[11px] tabular-nums text-muted-foreground" aria-hidden="true">
          {index + 1} de {total} · {category}
        </span>
        <span className="flex items-center gap-1.5" role="group" aria-label="Posição no carrossel de gráficos">
          {rhythmCategories.map((name, dotIndex) => (
            <button
              key={name}
              type="button"
              aria-label={`Ver gráfico ${dotIndex + 1} de ${total}: ${name}`}
              aria-current={dotIndex === index ? "true" : undefined}
              onClick={() => go(dotIndex)}
              className={`h-2.5 rounded-full transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                dotIndex === index ? "w-7 bg-primary" : "w-2.5 bg-white/20 hover:bg-white/40"
              }`}
            />
          ))}
        </span>
      </div>
    </div>
  );
}
