import type { HubScoreStatus } from "@/hooks/useAthleteScores";

export interface WeeklyCounts {
  treinos: number;
  nutri: number;
  minutos: number;
}

export type WeekRead = "loading" | "ready" | "unavailable";

export function weekRead(hasSnapshot: boolean, scoreStatus: HubScoreStatus): WeekRead {
  if (hasSnapshot) return "ready";
  return scoreStatus === "loading" ? "loading" : "unavailable";
}

export function hubFactLabel(
  hasSnapshot: boolean,
  scoreStatus: HubScoreStatus,
  value: string | null,
  empty: string,
): string {
  if (!hasSnapshot) return scoreStatus === "loading" ? "Lendo" : "Não confirmado";
  return value == null || value === "" ? empty : value;
}

export interface HubWeekCopy {
  trainStatus: string;
  dietStatus: string;
  guidance: string | null;
  sessionsLabel: string;
  barPercent: number | null;
  nutriSubtitle: string;
  nutriBadge: string;
  trainBadge: string;
}

/** Copy do brief semanal. `weekly` nulo significa que o snapshot ainda não chegou. */
export function describeHubWeek(weekly: WeeklyCounts | null, read: WeekRead): HubWeekCopy {
  if (weekly == null || read !== "ready") {
    const reading = read === "loading";
    return {
      trainStatus: reading ? "Lendo treinos da semana" : "Treinos da semana não confirmados",
      dietStatus: reading ? "Lendo registros de alimentação" : "Alimentação da semana não confirmada",
      guidance: null,
      sessionsLabel: reading ? "lendo" : "—",
      barPercent: null,
      nutriSubtitle: reading
        ? "Leitura das refeições ainda em andamento"
        : "Não foi possível confirmar as refeições da semana",
      nutriBadge: reading ? "Lendo" : "Não confirmado",
      trainBadge: reading ? "Lendo semana" : "Semana não confirmada",
    };
  }

  const trainStatus =
    weekly.treinos === 0 ? "Sem treino registrado esta semana"
    : weekly.treinos >= 5 ? "Meta semanal atingida"
    : weekly.treinos >= 3 ? "Bom ritmo"
    : "Ritmo inicial";
  const dietStatus =
    weekly.nutri === 0
      ? "Sem refeições registradas esta semana"
      : `${weekly.nutri} refeiç${weekly.nutri === 1 ? "ão registrada" : "ões registradas"} na semana`;

  return {
    trainStatus,
    dietStatus,
    guidance:
      weekly.treinos === 0
        ? "Comece com uma sessão curta hoje e registre. Consistência vem antes de intensidade."
        : weekly.nutri === 0
          ? "Seus treinos estão andando, mas a alimentação está sem registro. Registre a próxima refeição para fechar o quadro."
          : weekly.treinos < 3
            ? `Faltam ${5 - weekly.treinos} sessões para a meta da semana. Agende a próxima agora.`
            : null,
    sessionsLabel: `${weekly.treinos}/5`,
    barPercent: Math.min(100, Math.max(0, (weekly.treinos / 5) * 100)),
    nutriSubtitle:
      weekly.nutri > 0
        ? `${weekly.nutri} refeições registradas na semana`
        : "Nenhuma refeição registrada nesta semana",
    nutriBadge: weekly.nutri > 0 ? `${weekly.nutri} refeições` : "Sem registro",
    trainBadge: weekly.treinos > 0 ? `${weekly.treinos} na semana` : "Semana lida",
  };
}

/** Sufixo "· N/5 sessões" só com a semana confirmada. Sem snapshot, não desenha 0/5. */
export function weekSessionSuffix(weekly: WeeklyCounts | null, barPercent: number | null): string {
  if (weekly == null || barPercent == null) return "";
  return ` · ${weekly.treinos}/5 sessões`;
}

export type ConsoleWeekLine =
  | { kind: "pending"; label: "Lendo a semana…" | "Semana não confirmada" }
  | { kind: "ready"; treinos: number; minutos: number };

/**
 * Sessões do console vêm do snapshot do Hub, não do SYNC.
 * Sem snapshot, loading continua "lendo". Qualquer outro status sem snapshot
 * não vira 0 sessões. Snapshot já lido permanece, inclusive zero real.
 */
export function consoleWeekLine(
  weekly: WeeklyCounts | null,
  snapshotStatus: HubScoreStatus,
): ConsoleWeekLine {
  if (weekRead(weekly != null, snapshotStatus) !== "ready" || weekly == null) {
    return {
      kind: "pending",
      label: snapshotStatus === "loading" ? "Lendo a semana…" : "Semana não confirmada",
    };
  }
  return { kind: "ready", treinos: weekly.treinos, minutos: weekly.minutos };
}

export type RadarCoverage =
  | { kind: "pending"; label: "Lendo a cobertura da semana" | "Cobertura da semana não confirmada" }
  | { kind: "chart" };

/**
 * O radar do Hub só abre o gráfico depois do snapshot.
 * Sem snapshot, loading continua "lendo". Falha ou offline sem leitura anterior
 * não vira pedido para registrar os cinco eixos. Snapshot já lido, inclusive
 * com eixo ainda sem valor, permanece no gráfico: eixo vazio não é zero.
 */
export function radarCoverage(
  hasSnapshot: boolean,
  snapshotStatus: HubScoreStatus,
): RadarCoverage {
  if (hasSnapshot) return { kind: "chart" };
  return {
    kind: "pending",
    label: snapshotStatus === "loading"
      ? "Lendo a cobertura da semana"
      : "Cobertura da semana não confirmada",
  };
}

export interface HomeWeekMetric {
  value: string;
  suffix: string;
}

export interface HomeWeekMetrics {
  treinos: HomeWeekMetric;
  minutos: HomeWeekMetric;
  note: string | null;
}

/**
 * Métricas da semana no Início. O snapshot conta só sessões concluídas
 * válidas; com uma sessão em andamento hoje, "Treinos 0 / Minutos 0" lia
 * como nada acontecendo. A sessão em andamento entra no treino da semana
 * nomeada como tal, e minutos sem conclusão viram "—", nunca zero falso.
 */
export function homeWeekMetrics(
  weekly: WeeklyCounts,
  workoutInProgress: boolean,
): HomeWeekMetrics {
  if (!workoutInProgress) {
    return {
      treinos: { value: String(weekly.treinos), suffix: "concluídos na semana" },
      minutos: { value: String(weekly.minutos), suffix: "concluídos na semana" },
      note: null,
    };
  }
  return {
    treinos: {
      value: String(weekly.treinos + 1),
      suffix: weekly.treinos === 0 ? "em andamento" : "na semana · 1 em andamento",
    },
    minutos: weekly.minutos > 0
      ? { value: String(weekly.minutos), suffix: "concluídos · sessão em andamento" }
      : { value: "—", suffix: "sessão em andamento" },
    note: "A sessão em andamento já conta no treino da semana; os minutos entram quando você concluir.",
  };
}
