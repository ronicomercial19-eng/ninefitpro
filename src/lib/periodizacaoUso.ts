/**
 * Periodização de uso NINE (itens 6.2–6.5) — lógica pura, sem leitura de banco.
 *
 * Fonte: desenho aprovado (periodizacao-detalhada-nine.md /
 * periodizacao-app-nine.md). NINE do Rony Napoleão: N Neural, I Impulse,
 * N Nexus, E Exercise. Âncoras: impulso para começar, jornada para continuar.
 *
 * Regras que este módulo não quebra:
 * - Marco é por prova de uso (sessões concluídas e registradas), não por
 *   calendário: mês que fechou sem prova aparece como marco pendente e o
 *   foco dele se repete com ajuste — a fase não finge avanço.
 * - Sem sessão registrada não há jornada inventada: o dia 1 é o primeiro
 *   treino registrado.
 * - Resgate é porta aberta, sem pressão e sem oferta. Janela comercial
 *   anual (6.6) é decisão do Roni e NÃO mora aqui.
 * - Nenhum push real: resgate é leitura/estado na tela.
 *
 * Quem lê treinos é o componente, com o mesmo filtro da fonte única
 * (`status=completed` + `completion_valid`, ver services/activitySummary e
 * PR #161). Aqui só entram datas já lidas — nenhuma contagem nova nasce
 * fora desse filtro.
 */

export interface MacroMonth {
  month: number;
  quarter: 1 | 2 | 3 | 4;
  quarterName: string;
  name: string;
  focus: string;
  marco: string;
}

const QUARTERS = [
  "Fundação e prova",
  "Progressão",
  "Performance e permanência",
  "Consolidação e renovação",
] as const;

/** Macro — os 12 meses da jornada (6.2). */
export const MACRO_MONTHS: MacroMonth[] = [
  { month: 1, quarter: 1, quarterName: QUARTERS[0], name: "Prova de 30 dias", focus: "Aprender a treinar registrando", marco: "12+ sessões registradas ou 80% do planejado" },
  { month: 2, quarter: 1, quarterName: QUARTERS[0], name: "Consolidação", focus: "Repetir sem depender de motivação", marco: "4 semanas sem buraco maior que 3 dias" },
  { month: 3, quarter: 1, quarterName: QUARTERS[0], name: "Autonomia", focus: "Saber o que fazer em cada dia", marco: "Abrir o app e executar sem travar" },
  { month: 4, quarter: 2, quarterName: QUARTERS[1], name: "Carga", focus: "Registrar e bater a carga anterior", marco: "Carga registrada em 90% das sessões" },
  { month: 5, quarter: 2, quarterName: QUARTERS[1], name: "Técnica", focus: "Executar melhor, não só mais pesado", marco: "Técnica revisada nos exercícios-base" },
  { month: 6, quarter: 2, quarterName: QUARTERS[1], name: "Meio da jornada", focus: "Revisar meio ano", marco: "Decisão consciente de continuar" },
  { month: 7, quarter: 3, quarterName: QUARTERS[2], name: "Variação", focus: "Quebrar monotonia sem trocar tudo", marco: "Semana completa sem faltar por tédio" },
  { month: 8, quarter: 3, quarterName: QUARTERS[2], name: "Ritmo", focus: "Manter em semana ruim também", marco: "Treino feito mesmo na pior semana do mês" },
  { month: 9, quarter: 3, quarterName: QUARTERS[2], name: "Identidade", focus: "“Eu sou quem treina”", marco: "Se descrever pelo hábito, não pela meta" },
  { month: 10, quarter: 4, quarterName: QUARTERS[3], name: "Pico do ano", focus: "Melhor bloco do ano", marco: "Pico registrado com técnica segura" },
  { month: 11, quarter: 4, quarterName: QUARTERS[3], name: "Preparação", focus: "Organizar o próximo ciclo", marco: "Plano do próximo ano desenhado" },
  { month: 12, quarter: 4, quarterName: QUARTERS[3], name: "Fechamento e renovação", focus: "Celebrar e continuar", marco: "Renovação ou recompra sem dia perdido" },
];

/**
 * Referência de prova de uso por mês: o marco numérico do desenho é o do
 * mês 1 (12+ sessões registradas). Usamos o mesmo número como referência
 * visível de "mês com prova" nos demais meses, sempre rotulado como
 * referência — o marco textual de cada mês continua sendo o da tabela.
 */
export const MARCO_SESSOES_REFERENCIA = 12;

export interface MesoWeek {
  week: 1 | 2 | 3 | 4 | 5;
  name: string;
  training: string;
  system: string;
  closing: string;
}

/** Meso — as semanas de cada mês (6.3). 5ª semana = transição/deload. */
export const MESO_WEEKS: MesoWeek[] = [
  { week: 1, name: "Base", training: "Aprender o bloco, carga conservadora, técnica primeiro", system: "Novo bloco liberado, meta da semana, check-in reforçado", closing: "Domingo: revisão da semana" },
  { week: 2, name: "Carga", training: "Subir carga ou repetições onde registrou bem", system: "Comparação com a semana 1, RON cobra registro", closing: "Domingo: carga média vs. semana 1" },
  { week: 3, name: "Pico", training: "Semana mais forte do mês", system: "Desafio Comunidade, Move com meta, sono/água no check-in", closing: "Domingo: melhor sessão do mês marcada" },
  { week: 4, name: "Ajuste / deload", training: "Volume menor, técnica, mobilidade (LIMA)", system: "Ajuste de Treino e revisão mensal", closing: "Domingo: relatório do mês + próximo bloco" },
  { week: 5, name: "Transição / deload", training: "Semana de transição antes do próximo meso", system: "Próximo meso começa na segunda seguinte", closing: "Domingo: relatório do mês + próximo bloco" },
];

export interface MicroDay {
  /** 0 = domingo … 6 = sábado (Date.getDay). */
  weekday: number;
  label: string;
  type: string;
  action: string;
  record: string;
}

/** Micro — cada dia da semana (6.4). Domingo nunca é cobrança pesada. */
export const MICRO_DAYS: MicroDay[] = [
  { weekday: 1, label: "Segunda", type: "Treino A", action: "Abrir a semana treinando; bloco da semana visível", record: "Sessão + cargas + check-in" },
  { weekday: 2, label: "Terça", type: "Move / mobilidade", action: "Caminhada/corrida leve ou LIMA; sem zerar o dia", record: "Move ou mobilidade + água/sono" },
  { weekday: 3, label: "Quarta", type: "Treino B", action: "Segundo treino; progressão da semana", record: "Sessão + cargas + disposição" },
  { weekday: 4, label: "Quinta", type: "Recuperação ativa", action: "Mobilidade, Biblioteca técnica, Comunidade", record: "Check-in + 1 conteúdo ou interação" },
  { weekday: 5, label: "Sexta", type: "Treino C", action: "Fechar a semana forte", record: "Sessão + cargas + melhor série" },
  { weekday: 6, label: "Sábado", type: "Treino D ou Move", action: "Complemento / treino longo leve / evento", record: "Sessão ou Move + foto/registro opcional" },
  { weekday: 0, label: "Domingo", type: "Fechamento", action: "Revisão da semana, planejar a próxima", record: "Relatório semanal + agenda confirmada" },
];

export interface IntraStep {
  moment: string;
  what: string;
}

/** Intradiário — o dia por dentro (6.4): Sync → ação → registro → fechamento. */
export const INTRA_TRAINING_DAY: IntraStep[] = [
  { moment: "Acordar", what: "Sync do dia, disposição, sono da noite anterior" },
  { moment: "Manhã", what: "Treino do dia visível com horário; água começa a contar" },
  { moment: "Pré-treino", what: "Ajuste rápido: tempo e disposição definem a versão do treino" },
  { moment: "Treino", what: "Executar e registrar carga/repetições série a série" },
  { moment: "Pós-treino", what: "Sessão concluída marcada, melhor série destacada" },
  { moment: "Noite", what: "Fechamento: água total, disposição final, amanhã confirmado" },
];

export const INTRA_REST_DAY: IntraStep[] = [
  { moment: "Acordar", what: "Sync e disposição" },
  { moment: "Manhã", what: "Missão do dia: Move, mobilidade ou conteúdo — uma só" },
  { moment: "Ao longo do dia", what: "Água registrada; presença leve na Comunidade" },
  { moment: "Noite", what: "Fechamento igual ao dia de treino; próximo treino confirmado" },
];

export type RescueLevel = 0 | 1 | 2 | 3 | 7 | 14;

export interface RescueState {
  level: RescueLevel;
  /** Dias desde a última atividade registrada; null = nenhum registro ainda. */
  daysAway: number | null;
  title: string;
  message: string;
}

/** Resgate — quando o aluno some (6.5). Sem pressão, sem oferta, sem push. */
export function rescueState(daysAway: number | null): RescueState {
  if (daysAway === null) {
    return {
      level: 0,
      daysAway,
      title: "Jornada ainda não começou",
      message: "O dia 1 é o primeiro treino registrado. Um passo mínimo hoje já conta como prova.",
    };
  }
  if (daysAway <= 0) {
    return { level: 0, daysAway, title: "Você está na jornada", message: "Registro de hoje feito. Amanhã tem próximo passo definido." };
  }
  if (daysAway === 1) {
    return { level: 1, daysAway, title: "Impulso de hoje", message: "Ontem não teve registro — sem culpa. A missão de hoje continua aberta." };
  }
  if (daysAway === 2) {
    return { level: 2, daysAway, title: "A semana se ajusta", message: "Dois dias sem treino planejado: a semana se reorganiza, não se perde." };
  }
  if (daysAway < 7) {
    return { level: 3, daysAway, title: "Porta aberta", message: "Versão curta do treino vale como retorno. Passo mínimo, registrado." };
  }
  if (daysAway < 14) {
    return { level: 7, daysAway, title: "Recomeço limpo", message: "Semana base nova, sem cobrar o buraco. A jornada continua de onde você voltar." };
  }
  return {
    level: 14,
    daysAway,
    title: "Cuidado antes de qualquer coisa",
    message: "Faz um tempo sem registro. Quando voltar, o primeiro treino é leve e o marco de retorno é celebrado — sem oferta e sem pressão.",
  };
}

// --- datas (strings yyyy-mm-dd, dia de negócio) ---------------------------

const DAY_MS = 86_400_000;

export function parseDay(value: string | null | undefined): number | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  const time = Date.UTC(y, m - 1, d);
  const check = new Date(time);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
  return time;
}

export function formatDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

export function diffDays(from: string, to: string): number | null {
  const a = parseDay(from);
  const b = parseDay(to);
  if (a === null || b === null) return null;
  return Math.round((b - a) / DAY_MS);
}

/** Soma meses de calendário mantendo o dia (clamp no fim do mês). */
export function addMonths(day: string, months: number): string | null {
  const time = parseDay(day);
  if (time === null) return null;
  const date = new Date(time);
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return formatDay(target.getTime());
}

/**
 * Mês da jornada (1–12) pelo calendário desde o primeiro treino registrado.
 * null quando ainda não começou ou a data é inválida/futura.
 */
export function journeyMonth(startDay: string | null, today: string): number | null {
  if (!startDay) return null;
  const start = parseDay(startDay);
  const now = parseDay(today);
  if (start === null || now === null || now < start) return null;
  let month = 1;
  while (month < 12) {
    const next = addMonths(startDay, month);
    if (next === null || parseDay(next)! > now) break;
    month += 1;
  }
  return month;
}

/** Semana do meso (1–5) pelo dia do mês de calendário. */
export function mesoWeek(today: string): MesoWeek | null {
  const time = parseDay(today);
  if (time === null) return null;
  const day = new Date(time).getUTCDate();
  const week = Math.min(5, Math.ceil(day / 7)) as MesoWeek["week"];
  return MESO_WEEKS[week - 1];
}

export function microDay(today: string): MicroDay | null {
  const time = parseDay(today);
  if (time === null) return null;
  const weekday = new Date(time).getUTCDay();
  return MICRO_DAYS.find((d) => d.weekday === weekday) ?? null;
}

/** Segunda-feira da semana de `today` (yyyy-mm-dd). */
export function mondayOf(today: string): string | null {
  const time = parseDay(today);
  if (time === null) return null;
  const weekday = new Date(time).getUTCDay();
  const offset = (weekday + 6) % 7;
  return formatDay(time - offset * DAY_MS);
}

function validSortedDays(days: readonly string[]): string[] {
  return [...new Set(days.filter((d) => parseDay(d) !== null).map((d) => d.slice(0, 10)))].sort();
}

export function sessionsBetween(days: readonly string[], from: string, to: string): number {
  const a = parseDay(from);
  const b = parseDay(to);
  if (a === null || b === null) return 0;
  return days.filter((d) => {
    const t = parseDay(d);
    return t !== null && t >= a && t <= b;
  }).length;
}

export type MarcoStatus = "atingido" | "em-andamento" | "pendente" | "futuro";

export interface JourneyMonthState extends MacroMonth {
  status: MarcoStatus;
  /** Sessões registradas na janela deste mês da jornada. */
  sessions: number;
  windowStart: string | null;
  windowEnd: string | null;
}

export interface PeriodizacaoUso {
  started: boolean;
  startDay: string | null;
  /** Dia da jornada (1 = primeiro treino registrado); null se não começou. */
  journeyDay: number | null;
  current: JourneyMonthState | null;
  months: JourneyMonthState[];
  /** Mês anterior fechado sem prova: foco se repete com ajuste. */
  repeatFocus: MacroMonth | null;
  meso: MesoWeek | null;
  /** Sessões por semana do meso no mês de calendário atual (índice 0 = semana 1). */
  mesoSessions: number[];
  micro: MicroDay | null;
  /** Dias da semana atual (seg→dom) com marca de sessão registrada. */
  weekDays: { day: string; label: string; type: string; done: boolean; isToday: boolean }[];
  intra: IntraStep[];
  /** Próximo passo intradiário a partir do que já foi registrado hoje. */
  nextStep: string;
  report: {
    sessionsThisCalendarMonth: number;
    sessionsLast30Days: number;
    sessionsThisWeek: number;
    totalSessions: number;
    /** Relatório do mês aparece na semana de ajuste/transição. */
    isReportWeek: boolean;
  };
  rescue: RescueState;
}

/**
 * Monta o estado completo da periodização de uso a partir de datas já lidas.
 * `sessionDays`: datas de sessões concluídas e válidas (mesmo filtro da
 * fonte única). `checkinDays`: datas de check-in/Sync registradas.
 */
export function periodizacaoUso(input: {
  today: string;
  sessionDays: readonly string[];
  checkinDays?: readonly string[];
}): PeriodizacaoUso {
  const { today } = input;
  const sessions = validSortedDays(input.sessionDays);
  const checkins = validSortedDays(input.checkinDays ?? []);
  const startDay = sessions[0] ?? null;
  const currentMonth = journeyMonth(startDay, today);

  const months: JourneyMonthState[] = MACRO_MONTHS.map((macro) => {
    if (!startDay || currentMonth === null) {
      return { ...macro, status: "futuro" as const, sessions: 0, windowStart: null, windowEnd: null };
    }
    const windowStart = addMonths(startDay, macro.month - 1);
    const nextStart = addMonths(startDay, macro.month);
    const windowEnd = nextStart ? formatDay(parseDay(nextStart)! - DAY_MS) : null;
    const count =
      windowStart && windowEnd
        ? sessionsBetween(input.sessionDays, windowStart, macro.month === currentMonth ? today : windowEnd)
        : 0;
    const status: MarcoStatus =
      macro.month > currentMonth
        ? "futuro"
        : count >= MARCO_SESSOES_REFERENCIA
          ? "atingido"
          : macro.month === currentMonth
            ? "em-andamento"
            : "pendente";
    return { ...macro, status, sessions: count, windowStart, windowEnd };
  });

  const current = currentMonth ? months[currentMonth - 1] : null;
  const previous = currentMonth && currentMonth > 1 ? months[currentMonth - 2] : null;
  const repeatFocus = previous && previous.status === "pendente" ? previous : null;

  const meso = mesoWeek(today);
  const todayTime = parseDay(today);
  const monthStart = todayTime !== null ? formatDay(Date.UTC(new Date(todayTime).getUTCFullYear(), new Date(todayTime).getUTCMonth(), 1)) : today;
  const mesoSessions = [0, 0, 0, 0, 0];
  for (const day of input.sessionDays) {
    const t = parseDay(day);
    if (t === null || day.slice(0, 7) !== today.slice(0, 7)) continue;
    mesoSessions[Math.min(4, Math.floor((new Date(t).getUTCDate() - 1) / 7))] += 1;
  }

  const monday = mondayOf(today);
  const weekDays = MICRO_DAYS.map((micro, index) => {
    const day = monday ? formatDay(parseDay(monday)! + index * DAY_MS) : today;
    return {
      day,
      label: micro.label,
      type: micro.type,
      done: sessions.includes(day),
      isToday: day === today,
    };
  });

  const micro = microDay(today);
  const isTrainingDay = micro !== null && micro.type.startsWith("Treino");
  const checkedInToday = checkins.includes(today);
  const trainedToday = sessions.includes(today);
  const nextStep = !checkedInToday
    ? "Sync de hoje: disposição e sono em 1 minuto."
    : isTrainingDay && !trainedToday
      ? `${micro!.type} de hoje: executar e registrar série a série.`
      : "Fechamento do dia: água, disposição final e amanhã confirmado.";

  const lastActivity = [sessions[sessions.length - 1], checkins[checkins.length - 1]]
    .filter((d): d is string => Boolean(d))
    .sort()
    .pop() ?? null;
  const daysAway = lastActivity ? diffDays(lastActivity, today) : null;

  return {
    started: startDay !== null,
    startDay,
    journeyDay: startDay ? (diffDays(startDay, today) ?? 0) + 1 : null,
    current,
    months,
    repeatFocus,
    meso,
    mesoSessions,
    micro,
    weekDays,
    intra: isTrainingDay ? INTRA_TRAINING_DAY : INTRA_REST_DAY,
    nextStep,
    report: {
      sessionsThisCalendarMonth: sessionsBetween(input.sessionDays, monthStart, today),
      sessionsLast30Days: sessionsBetween(
        input.sessionDays,
        todayTime !== null ? formatDay(todayTime - 29 * DAY_MS) : today,
        today,
      ),
      sessionsThisWeek: monday ? sessionsBetween(input.sessionDays, monday, today) : 0,
      totalSessions: input.sessionDays.filter((d) => parseDay(d) !== null).length,
      isReportWeek: meso !== null && meso.week >= 4,
    },
    rescue: rescueState(daysAway !== null && daysAway < 0 ? 0 : daysAway),
  };
}
