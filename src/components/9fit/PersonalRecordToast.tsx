import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";

export interface PersonalRecordData {
  id?: string;
  exerciseName: string;
  newValue: number;
  previousValue?: number | null;
  unit?: string;
  date?: string;
  athleteName?: string;
}

// Global event bus for Personal Record Toasts
type PRListener = (data: PersonalRecordData) => void;
const listeners = new Set<PRListener>();

export function triggerPersonalRecordToast(data: PersonalRecordData) {
  listeners.forEach((fn) => fn(data));
}

// Optional audio feedback using Web Audio API (gentle triumph chord)
function playVictoryChime() {
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;

    // Frequencies for a bright triumph arpeggio (C5, E5, G5, C6)
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);

      gain.gain.setValueAtTime(0, now + idx * 0.08);
      gain.gain.linearRampToValueAtTime(0.14, now + idx * 0.08 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.6);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.7);
    });
  } catch {
    // Audio contexts might be blocked until user gesture, safely ignore
  }
}

export function PersonalRecordToastContainer() {
  const [activeRecord, setActiveRecord] = useState<PersonalRecordData | null>(null);

  useEffect(() => {
    const handlePR: PRListener = (data) => {
      setActiveRecord(data);
      playVictoryChime();

      if (typeof navigator !== "undefined" && navigator.vibrate) {
        try {
          navigator.vibrate([40, 60, 40]);
        } catch {
          // ignore
        }
      }
    };

    listeners.add(handlePR);
    return () => {
      listeners.delete(handlePR);
    };
  }, []);

  useEffect(() => {
    if (!activeRecord) return;
    const timer = setTimeout(() => {
      setActiveRecord(null);
    }, 7000);
    return () => clearTimeout(timer);
  }, [activeRecord]);

  if (!activeRecord) return null;

  const unit = activeRecord.unit || "kg";
  const prev = activeRecord.previousValue;
  const current = activeRecord.newValue;
  const delta = prev != null && prev > 0 ? current - prev : null;
  const pct = prev != null && prev > 0 ? ((current - prev) / prev) * 100 : null;

  return (
    <AnimatePresence>
      <div className="fixed top-4 left-0 right-0 z-[9999] flex justify-center px-4 pointer-events-none">
        <motion.div
          initial={{ opacity: 0, y: -40, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.95 }}
          transition={{ type: "spring", stiffness: 400, damping: 28 }}
          className="pointer-events-auto relative w-full max-w-md overflow-hidden rounded-2xl border border-white/15 bg-background p-5 text-foreground"
        >
          <div className="relative z-10 flex items-start gap-3.5">
            {/* Content Details */}
            <div className="flex-1 min-w-0 pr-6">
              <div className="flex items-center gap-1.5 mb-1">
                <span className="text-[10px] font-mono font-bold tracking-[0.25em] uppercase text-primary">
                  Recorde
                </span>
              </div>

              <h4 className="font-serif italic text-xl truncate leading-tight text-foreground">
                {activeRecord.exerciseName}
              </h4>

              {/* Metric Breakdown */}
              <div className="flex items-baseline gap-2 mt-2">
                <div className="flex items-baseline gap-1">
                  <span className="font-serif italic text-6xl leading-none text-foreground">
                    {current}
                  </span>
                  <span className="text-sm text-champagne">
                    {unit}
                  </span>
                </div>

                {delta !== null && delta > 0 ? (
                  <div className="flex items-baseline gap-1 font-serif italic text-2xl text-champagne">
                    +{delta} {unit}
                    {pct !== null && (
                      <span className="opacity-80">({pct > 0 ? `+${pct.toFixed(1)}%` : ""})</span>
                    )}
                  </div>
                ) : (
                  <span className="text-[11px] uppercase tracking-[0.18em] text-champagne">Primeiro marco</span>
                )}
              </div>

              {prev !== undefined && prev !== null && prev > 0 && (
                <p className="text-[11px] font-mono text-neutral-400 mt-1">
                  Antes: <span className="text-champagne">{prev} {unit}</span>
                </p>
              )}
            </div>

            {/* Close Button */}
            <button
              onClick={() => setActiveRecord(null)}
              className="absolute top-3 right-3 text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
              aria-label="Fechar notificação de recorde"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Bottom Progress Bar */}
          <div className="mt-3 w-full bg-white/10 h-0.5 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: "100%" }}
              animate={{ width: "0%" }}
              transition={{ duration: 7, ease: "linear" }}
              className="h-full bg-primary"
            />
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
