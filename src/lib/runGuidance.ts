/**
 * Corrida guiada: motor de regras determinístico (sem IA em tempo real).
 * Entra o ritmo ao vivo (janela de ~10 s do moveMetrics) e a distância; sai, no máximo,
 * uma frase curta. Regras: tolerância, tempo mínimo fora do corredor, intervalo entre avisos.
 * O RON explica o plano antes e analisa depois; durante a corrida só este motor fala.
 */

export type RunDistance = 10 | 21 | 42;

export interface RunPlanInput {
  distanceKm: RunDistance;
  /** Tempo alvo total em segundos. Null = "terminar": usa o ritmo confortável do histórico. */
  goalSeconds?: number | null;
  /** Ritmo confortável (s/km) vindo do histórico, usado quando não há tempo alvo. */
  comfortablePaceSecPerKm?: number | null;
}

export interface PlanSegment {
  fromKm: number;
  toKm: number;
  /** Ritmo alvo em s/km; null = trecho livre (sem aviso de ritmo). */
  paceSecPerKm: number | null;
  label: 'aquecer' | 'ritmo alvo' | 'livre';
}

export interface RunPlan {
  distanceKm: RunDistance;
  targetPaceSecPerKm: number;
  goalSeconds: number;
  toleranceSecPerKm: number;
  segments: PlanSegment[];
  /** Orientação de hidratação só onde há regra simples e segura; null = não falar. */
  hydrationNote: string | null;
}

export const WARMUP_KM = 2;
export const FINAL_FREE_KM = 2;
export const WARMUP_EXTRA_SEC_PER_KM = 10;
export const PACE_TOLERANCE_SEC_PER_KM = 6;

/** Volume semanal mínimo (km, média das últimas 4 semanas). Limiares conservadores a validar com o professor. */
export const MIN_WEEKLY_KM: Record<RunDistance, number> = { 10: 0, 21: 15, 42: 30 };

export function runReadiness(distanceKm: RunDistance, weeklyKmLast4Weeks: number | null | undefined) {
  const min = MIN_WEEKLY_KM[distanceKm];
  if (min === 0) return { ok: true as const, message: null };
  if (weeklyKmLast4Weeks == null) {
    return { ok: false as const, message: `Para ${distanceKm} km precisamos ver seu volume recente. Registre corridas por algumas semanas.` };
  }
  if (weeklyKmLast4Weeks < min) {
    return { ok: false as const, message: `Para ${distanceKm} km, o mínimo é ${min} km por semana nas últimas 4 semanas. Você está em ${Math.round(weeklyKmLast4Weeks)} km.` };
  }
  return { ok: true as const, message: null };
}

export function buildRunPlan(input: RunPlanInput): RunPlan | null {
  const { distanceKm } = input;
  let target: number | null = null;
  if (input.goalSeconds && input.goalSeconds > 0) target = input.goalSeconds / distanceKm;
  else if (input.comfortablePaceSecPerKm && input.comfortablePaceSecPerKm > 0) target = input.comfortablePaceSecPerKm;
  // Faixa plausível de corrida: 2:24–15:00/km. Fora disso é erro de entrada/histórico, não plano.
  if (target == null || !Number.isFinite(target) || target < 144 || target > 900) return null;
  target = Math.round(target);
  const goalSeconds = input.goalSeconds && input.goalSeconds > 0 ? Math.round(input.goalSeconds) : Math.round(target * distanceKm);
  const finalFrom = Math.max(WARMUP_KM, distanceKm - FINAL_FREE_KM);
  return {
    distanceKm,
    targetPaceSecPerKm: target,
    goalSeconds,
    toleranceSecPerKm: PACE_TOLERANCE_SEC_PER_KM,
    segments: [
      { fromKm: 0, toKm: WARMUP_KM, paceSecPerKm: target + WARMUP_EXTRA_SEC_PER_KM, label: 'aquecer' },
      { fromKm: WARMUP_KM, toKm: finalFrom, paceSecPerKm: target, label: 'ritmo alvo' },
      { fromKm: finalFrom, toKm: distanceKm, paceSecPerKm: null, label: 'livre' },
    ],
    // Só 10 km (até ~1 h): beber conforme a sede. Acima disso a regra depende de validação com nutricionista.
    hydrationNote: distanceKm === 10 ? 'Hidratação: beba conforme a sede.' : null,
  };
}

export function segmentAt(plan: RunPlan, distanceKm: number): PlanSegment {
  return plan.segments.find((s) => distanceKm >= s.fromKm && distanceKm < s.toKm) ?? plan.segments[plan.segments.length - 1];
}

export function formatPace(secPerKm: number): string {
  const total = Math.round(secPerKm);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function spokenPace(secPerKm: number): string {
  const total = Math.round(secPerKm);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return s === 0 ? `${m} minutos por quilômetro` : `${m} minutos e ${s} segundos por quilômetro`;
}

function spokenDuration(sec: number): string {
  const total = Math.round(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m} minutos e ${s} segundos`;
}

export type CueKind = 'start' | 'faster' | 'slower' | 'back_on_pace' | 'km' | 'final_free' | 'done';
export interface Cue {
  kind: CueKind;
  text: string;
  /** Maior = mais importante quando duas falas disputam o mesmo instante. */
  priority: number;
}

export interface GuideSample {
  elapsedSec: number;
  distanceKm: number;
  /** Ritmo ao vivo (s/km) da janela do GPS; null quando parado ou sem leitura confiável. */
  livePaceSecPerKm: number | null;
}

const SETTLE_SEC = 45;
const MIN_DISTANCE_FOR_PACE_CUES_KM = 0.15;
const OFF_TARGET_MIN_SEC = 20;
const PACE_CUE_COOLDOWN_SEC = 45;
const SAME_DIRECTION_REPEAT_SEC = 90;
const SEVERE_DEVIATION_SEC_PER_KM = 20;
const SEVERE_COOLDOWN_SEC = 30;
const KM_CUE_MIN_GAP_SEC = 10;

/** Estado interno do guia. Uma instância por corrida. */
export class RunGuide {
  private offSince: number | null = null;
  private offDirection: 'faster' | 'slower' | null = null;
  private lastPaceCueAt = -Infinity;
  private lastPaceCueDirection: 'faster' | 'slower' | null = null;
  private lastAnyCueAt = -Infinity;
  private lastKmAnnounced = 0;
  private started = false;
  private announcedFinalFree = false;
  private announcedDone = false;
  private correctionPending = false;

  constructor(private readonly plan: RunPlan) {}

  /** Chamar a cada atualização do GPS (~1 s) enquanto corre e não está pausado. */
  update(sample: GuideSample): Cue | null {
    const { elapsedSec, distanceKm, livePaceSecPerKm } = sample;
    const plan = this.plan;

    if (!this.started) {
      this.started = true;
      return this.emit('start', elapsedSec, 100, `Corrida guiada iniciada. Aquecimento: ${spokenPace(plan.targetPaceSecPerKm + WARMUP_EXTRA_SEC_PER_KM)} nos primeiros ${WARMUP_KM} quilômetros.`);
    }

    if (!this.announcedDone && distanceKm >= plan.distanceKm) {
      this.announcedDone = true;
      return this.emit('done', elapsedSec, 100, `Distância concluída. Tempo: ${spokenDuration(elapsedSec)}.`);
    }

    const finalFrom = plan.segments[plan.segments.length - 1].fromKm;
    if (!this.announcedFinalFree && distanceKm >= finalFrom && finalFrom < plan.distanceKm) {
      this.announcedFinalFree = true;
      return this.emit('final_free', elapsedSec, 80, `Últimos ${Math.round(plan.distanceKm - finalFrom)} quilômetros. Libere o ritmo se estiver bem.`);
    }

    const paceCue = this.paceCue(sample);
    if (paceCue) return paceCue;

    const completedKm = Math.floor(distanceKm);
    if (completedKm > this.lastKmAnnounced && completedKm < plan.distanceKm) {
      this.lastKmAnnounced = completedKm;
      if (elapsedSec - this.lastAnyCueAt >= KM_CUE_MIN_GAP_SEC) {
        const avg = completedKm > 0 ? elapsedSec / completedKm : 0;
        return this.emit('km', elapsedSec, 40, `Quilômetro ${completedKm}. Ritmo médio: ${spokenPace(avg)}.`);
      }
    }
    return null;
  }

  private paceCue(sample: GuideSample): Cue | null {
    const { elapsedSec, distanceKm, livePaceSecPerKm } = sample;
    const seg = segmentAt(this.plan, distanceKm);
    if (seg.paceSecPerKm == null || livePaceSecPerKm == null || elapsedSec < SETTLE_SEC || distanceKm < MIN_DISTANCE_FOR_PACE_CUES_KM) {
      this.offSince = null;
      this.offDirection = null;
      return null;
    }
    const dev = livePaceSecPerKm - seg.paceSecPerKm; // negativo = mais rápido que o alvo
    const tol = this.plan.toleranceSecPerKm;
    const direction: 'faster' | 'slower' | null = dev < -tol ? 'faster' : dev > tol ? 'slower' : null;

    if (direction == null) {
      this.offSince = null;
      this.offDirection = null;
      if (this.correctionPending && elapsedSec - this.lastPaceCueAt >= 15) {
        this.correctionPending = false;
        return this.emit('back_on_pace', elapsedSec, 30, 'Ritmo certo. Mantenha.');
      }
      return null;
    }

    if (this.offDirection !== direction) {
      this.offDirection = direction;
      this.offSince = elapsedSec;
      return null;
    }
    if (this.offSince == null || elapsedSec - this.offSince < OFF_TARGET_MIN_SEC) return null;

    const severe = Math.abs(dev) >= SEVERE_DEVIATION_SEC_PER_KM;
    const cooldown = severe ? SEVERE_COOLDOWN_SEC : PACE_CUE_COOLDOWN_SEC;
    if (elapsedSec - this.lastPaceCueAt < cooldown) return null;
    if (direction === this.lastPaceCueDirection && elapsedSec - this.lastPaceCueAt < SAME_DIRECTION_REPEAT_SEC && !severe) return null;

    const secs = Math.round(Math.abs(dev));
    this.lastPaceCueAt = elapsedSec;
    this.lastPaceCueDirection = direction;
    this.correctionPending = true;
    const target = spokenPace(seg.paceSecPerKm);
    const text = direction === 'faster'
      ? (severe ? `Rápido demais. Você está ${secs} segundos por quilômetro acima do plano. Diminua e segure ${target}.` : `Você está ${secs} segundos mais rápido que o plano. Solte um pouco e segure ${target}.`)
      : `Você está ${secs} segundos mais lento que o plano. Aumente um pouco e segure ${target}.`;
    return this.emit(direction, elapsedSec, severe ? 90 : 60, text);
  }

  private emit(kind: CueKind, atSec: number, priority: number, text: string): Cue {
    this.lastAnyCueAt = atSec;
    return { kind, text, priority };
  }
}
