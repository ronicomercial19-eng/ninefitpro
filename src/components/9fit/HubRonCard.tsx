import { supabase } from "@/integrations/supabase/client";
import { businessDate } from "@/services/dailyContextRules";
import { toast } from "sonner";
import { MessageCircle, ChevronRight, Brain, Zap, Calendar, Droplets } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { HubScoreStatus } from "@/hooks/useAthleteScores";
import { useTiltCard } from "@/hooks/useTiltCard";
import { lazy, Suspense, useEffect, useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAthleteId } from "@/hooks/useAthleteId";
import { useRonResultCards } from "@/hooks/useRonResultCards";
import { ronTodayCopy } from "./ronTodayCopy";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const EmojiCalibrationQuiz = lazy(() =>
  import('./EmojiCalibrationQuiz').then((module) => ({ default: module.EmojiCalibrationQuiz }))
);

interface Props {
  syncScore: number | null;
  scoreStatus: HubScoreStatus;
  name?: string;
}

/** "NINE" / "nine" / "Nine Silva" → "Nine" (primeiro nome, capitalização normal). */
function friendlyFirstName(name?: string): string {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  if (!first) return "";
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}

/** Com saudação na frente, a frase continua em minúscula: "Nine, seus registros…". */
function lowerFirst(text: string): string {
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

export function HubRonCard({ syncScore, scoreStatus, name }: Props) {
  const navigate = useNavigate();
  const today = ronTodayCopy(scoreStatus, syncScore);
  const color = "hsl(var(--primary))";
  const { athleteId } = useAthleteId();
  const results = useRonResultCards(athleteId);
  const waterBusy = useRef(false);
  const greeting = friendlyFirstName(name);
  async function logWater() {
    if (!athleteId || waterBusy.current) return;
    waterBusy.current = true;
    try {
      const { error } = await supabase
        .from("hydration_logs")
        .insert({
          athlete_id: athleteId,
          log_date: businessDate(),
          amount_ml: 500,
        })
        .select("id")
        .single();
      if (error) throw error;
      [
        "9fit:hydration-updated",
        "9fit:water-updated",
        "9fit:sync_updated",
      ].forEach((event) => window.dispatchEvent(new Event(event)));
      toast.success("500 ml de água registrados");
    } catch {
      toast.error("Não foi possível registrar a água.");
    } finally {
      waterBusy.current = false;
    }
  }
  const [index, setIndex] = useState(0),
    [calibration, setCalibration] = useState(false);
  useEffect(() => {
    setIndex(0);
    setCalibration(false);
  }, [athleteId]);
  const slides = [
    {
      id: "today",
      title: today.title,
      description: today.description,
      action: today.action,
      route: "/9fit/ron",
    },
    ...results.cards,
  ];
  const selected = slides[Math.min(index, slides.length - 1)];
  useEffect(() => {
    setIndex((i) => Math.min(i, slides.length - 1));
  }, [slides.length]);
  // Sem auto-play: o aluno navega no próprio ritmo (‹ ›). Nada troca sozinho.

  const tiltRef = useTiltCard<HTMLDivElement>({
    haloColor: `color-mix(in srgb, ${color} 10%, transparent)`,
    maxTilt: 5,
    scale: 1.012,
  });

  return (
    <div
      ref={tiltRef}
      className="w-full text-left hub-card-interactive rounded-3xl border p-4 sm:p-5 relative overflow-hidden group border-primary/25 hover:border-primary/40 bg-background transition-all duration-300"
      style={{
        boxShadow: `0 8px 30px -12px color-mix(in srgb, ${color} 7%, transparent)`,
      }}
    >
      {/* Luz periférica — bem suave, pra não competir com o resto do Hub */}
      <div
        className="absolute inset-0 opacity-[0.06] pointer-events-none transition-opacity duration-500 group-hover:opacity-[0.10]"
        style={{
          background: `radial-gradient(circle at 10% 20%, ${color}, transparent 65%)`,
        }}
      />

      {/* Hairline sutil com a cor de estado do Ron */}
      <div
        className="absolute top-0 left-0 right-0 h-[1px] opacity-30 group-hover:opacity-50 transition-opacity"
        style={{
          background: `linear-gradient(90deg, transparent, ${color}, transparent)`,
        }}
      />

      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {/* Header limpo e sofisticado do Mentor */}
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span
              className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest px-2.5 py-1 rounded-full font-bold border transition-all"
              style={{
                background: `color-mix(in srgb, ${color} 9%, transparent)`,
                borderColor: `color-mix(in srgb, ${color} 21%, transparent)`,
                color,
              }}
            >
              <Brain className="w-3 h-3" />
              RON IA · {today.chip}
            </span>

            <span className="flex items-center gap-1 text-[10px] font-mono text-neutral-400">
              <Zap className="w-3 h-3 text-primary" />
              {today.signal}
            </span>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={selected.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="min-h-[100px]"
            >
              <p className="font-display text-base sm:text-lg font-semibold leading-snug text-white">
                {greeting ? `${greeting}, ${lowerFirst(selected.title)}` : selected.title}
              </p>
              <p className="text-sm text-neutral-400 mt-2 leading-relaxed">
                {selected.description}
              </p>
              <button
                type="button"
                className="mt-3 min-h-11 text-sm font-semibold text-primary"
                onClick={(e) => {
                  e.stopPropagation();
                  if (selected.id === "today" && today.openCheckin)
                    setCalibration(true);
                  else navigate(selected.route);
                }}
              >
                {selected.action} →
              </button>
            </motion.div>
          </AnimatePresence>
          {slides.length > 1 && (
            <div
              className="mt-3 flex items-center justify-between gap-2"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                aria-label="Resultado anterior"
                className="p-2 text-primary"
                onClick={() =>
                  setIndex((i) => (i - 1 + slides.length) % slides.length)
                }
              >
                ‹
              </button>
              <span className="text-xs text-neutral-400">
                {Math.min(index, slides.length - 1) + 1}/{slides.length}
              </span>
              <button
                aria-label="Próximo resultado"
                className="p-2 text-primary"
                onClick={() => setIndex((i) => (i + 1) % slides.length)}
              >
                ›
              </button>
            </div>
          )}
          {results.failed && (
            <button
              className="text-xs text-neutral-400"
              onClick={(e) => {
                e.stopPropagation();
                void results.refresh();
              }}
            >
              Resultados indisponíveis · tentar novamente
            </button>
          )}

          {/* Atalhos rápidos do Concierge — mesmo peso visual, nenhum "ativo" */}
          <div className="mt-3.5 pt-3 border-t border-white/10 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                window.dispatchEvent(
                  new CustomEvent("9fit:open-ron-concierge")
                );
              }}
              className="text-[11px] font-semibold px-3 py-1.5 rounded-[14px] bg-white/5 text-neutral-300 border border-white/10 hover:bg-white/10 hover:text-white transition-all flex items-center gap-1"
            >
              <MessageCircle strokeWidth={1.75} className="h-5 w-5" />
              Concierge
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                window.dispatchEvent(
                  new CustomEvent("9fit:open-ron-concierge", {
                    detail: {
                      prompt:
                        "Sincronize os treinos da minha semana na minha Google Agenda",
                    },
                  })
                );
              }}
              className="text-[11px] font-semibold px-3 py-1.5 rounded-[14px] bg-white/5 text-neutral-300 border border-white/10 hover:bg-white/10 hover:text-white transition-all flex items-center gap-1"
            >
              <Calendar strokeWidth={1.75} className="h-5 w-5" aria-hidden="true" /> Google Agenda
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void logWater();
              }}
              className="text-[11px] font-semibold px-3 py-1.5 rounded-[14px] bg-white/5 text-neutral-300 border border-white/10 hover:bg-white/10 hover:text-white transition-all flex items-center gap-1"
            >
              <Droplets strokeWidth={1.75} className="h-5 w-5" aria-hidden="true" /> +500ml Água
            </button>
          </div>
        </div>

        {/* Botão de expansão tátil com halo */}
        <div
          className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border border-white/10 group-hover:border-white/30 bg-white/[0.04] transition-all mt-0.5"
          style={{ color }}
        >
          <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
        </div>
      </div>
      <div onClick={(e) => e.stopPropagation()}>
        <Dialog open={calibration} onOpenChange={setCalibration}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Calibração diária</DialogTitle>
            </DialogHeader>
            {calibration && <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Carregando…</p>}><EmojiCalibrationQuiz
              onComplete={() => {
                setCalibration(false);
                window.dispatchEvent(new Event("9fit:sync_updated"));
              }}
            /></Suspense>}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
