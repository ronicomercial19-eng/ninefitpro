export type ModuleLink = "native" | "configured" | "not_configured";

export interface ConfirmedCatalog<T> {
  scope: string;
  items: T[];
  statusByKey: Record<string, ModuleLink>;
  iframeByKey: Record<string, string | null>;
}

export interface CatalogRead<T> {
  items: T[];
  statusByKey: Record<string, ModuleLink>;
  iframeByKey: Record<string, string | null>;
  confirmed: ConfirmedCatalog<T> | null;
  stale: boolean;
  unread: boolean;
}

const PARTNERS = new Set(["staff", "store", "foods", "events"]);

/**
 * Nome → estado → ação por módulo (item 3.8). O estado diz o que a tela é
 * de verdade hoje — inclusive quando ela repete outra tela (4.7) — sem
 * inventar benefício, preço ou integração. Prime Pass: sem benefício extra
 * além do acesso contratado; validação de custo/entrega é decisão do Roni.
 */
const MODULE_STATE: Record<string, string> = {
  staff: "Profissionais e agendamento fora da rotina do app",
  smarttreino: "Ativo no app · ajuste do treino prescrito",
  prime_pass: "Mesma tela de Planos · acesso contratado, sem benefício extra de Prime Pass",
  biblioteca: "Ativo no app · materiais do professor",
  ron: "Ativo no app · assistente com o seu contexto",
  progress: "Ativo no app · avaliações e histórico",
  foods: "Dieta nativa sincronizada · 9Foods externo sem login automático",
  store: "Planos dentro do app · drops de produtos quando abrirem",
  healthflix: "Ativo no app · aulas e conteúdo em vídeo",
  habitflow: "Ativo no app · começa com o seu primeiro hábito",
  zap: "Conversa com o profissional vinculado · sem vínculo, a tela orienta",
  events: "Agenda oficial fora do app · data e local confirmados lá",
  community: "Ativo no app · publicações de outros alunos",
  nexus: "Mesmo Sync do Início e do Hub · avisos neste aparelho",
  planejamento: "Ativo no app · ciclo e fases do plano",
  academy: "Conteúdo e formação fora da rotina do app",
  move: "Ativo no app · movimento e mobilidade do dia",
  postura_pro: "Ativo no app · avaliação e correção postural",
  protocols: "Ativo no app · protocolos do dia",
  train: "Ativo no app · treino prescrito de hoje",
  social: "Ativo no app · ranking de alunos por XP e nível",
  collections: "Ativo no app · coleções e programas",
  pos_treino: "Ativo no app · resposta ao treino concluído",
};

const MODULE_ACTION: Record<string, string> = {
  staff: "Encontrar profissional",
  smarttreino: "Ajustar meu treino",
  prime_pass: "Ver plano e acesso",
  biblioteca: "Ver materiais",
  ron: "Perguntar ao RON",
  progress: "Ver evolução",
  foods: "Registrar na dieta",
  store: "Ver planos e drops",
  healthflix: "Buscar aula",
  habitflow: "Criar ou marcar hábito",
  zap: "Abrir mensagens",
  events: "Ver agenda de eventos",
  community: "Abrir comunidade",
  nexus: "Ver Sync e avisos",
  planejamento: "Ver meu ciclo",
  academy: "Abrir Academy",
  move: "Abrir Move",
  postura_pro: "Avaliar postura",
  protocols: "Ver protocolos",
  train: "Abrir treino de hoje",
  social: "Ver ranking",
  collections: "Ver coleções",
  pos_treino: "Registrar pós-treino",
};

export function moduleActionCopy(key: string): string {
  return MODULE_ACTION[canonicalCatalogKey(key)] ?? "Abrir módulo";
}

/** Estado honesto: cópia específica só com destino confirmado. */
export function moduleStateCopy(
  key: string,
  status: ModuleLink | undefined,
  unread: boolean,
): string {
  if (unread || !status) return "Leitura do módulo não confirmada";
  if (status === "not_configured")
    return "Integração não confirmada · módulo visível, destino ainda não liberado";
  const specific = MODULE_STATE[canonicalCatalogKey(key)];
  if (specific) return specific;
  return status === "native" ? "Disponível no app" : "Serviço externo configurado";
}

export interface CatalogModuleLike {
  key: string;
  name?: string;
  description?: string;
  category?: string;
  cta_route?: string | null;
  display_order?: number;
  hero_image?: string | null;
  connector_key?: string | null;
}

/**
 * Junta catálogo do banco com a lista canônica sem duplicar módulo (4.7):
 * aliases (primepass, progresso, eventos, 9zap…) caem numa chave só; nome,
 * descrição, categoria, rota e ordem canônicos vencem a cópia do banco —
 * é o que impede "Prime Pass" com promessa antiga de voltar pelo catálogo.
 * Módulo desconhecido do banco continua visível (ativar, nunca esconder);
 * do banco só aproveitamos imagem e conector nos módulos conhecidos.
 */
export function mergeCatalogModules<T extends CatalogModuleLike>(
  canonical: T[],
  fromDb: T[],
): T[] {
  const byKey = new Map<string, T>();
  for (const mod of canonical) byKey.set(canonicalCatalogKey(mod.key), { ...mod });
  for (const mod of fromDb) {
    const key = canonicalCatalogKey(mod.key);
    const known = byKey.get(key);
    if (known) {
      byKey.set(key, {
        ...known,
        hero_image: mod.hero_image ?? known.hero_image ?? null,
        connector_key: known.connector_key ?? mod.connector_key ?? null,
      });
    } else if (!byKey.has(key)) {
      byKey.set(key, { ...mod, key });
    }
  }
  return [...byKey.values()].sort(
    (a, b) => (a.display_order || 0) - (b.display_order || 0),
  );
}

/** Catálogo já confirmado não vira "desligado" se a consulta seguinte falhar. */
export function catalogAfterRead<T>(
  previous: ConfirmedCatalog<T> | null,
  scope: string,
  failed: boolean,
  items: T[],
  statusByKey: Record<string, ModuleLink>,
  iframeByKey: Record<string, string | null>,
): CatalogRead<T> {
  if (!failed) {
    return {
      items,
      statusByKey,
      iframeByKey,
      confirmed: { scope, items, statusByKey, iframeByKey },
      stale: false,
      unread: false,
    };
  }
  if (previous?.scope === scope) {
    return {
      items: previous.items,
      statusByKey: previous.statusByKey,
      iframeByKey: previous.iframeByKey,
      confirmed: previous,
      stale: true,
      unread: false,
    };
  }
  return {
    items,
    statusByKey: {},
    iframeByKey: {},
    confirmed: null,
    stale: false,
    unread: true,
  };
}

export function hologramStatusCopy(
  key: string,
  status: ModuleLink | undefined,
  unread: boolean,
): string {
  return moduleStateCopy(key, status, unread);
}

export function cardStatusCopy(
  key: string,
  status: ModuleLink | undefined,
  unread: boolean,
): string {
  if (!unread && status === "configured" && !PARTNERS.has(canonicalCatalogKey(key)))
    return `${moduleStateCopy(key, status, unread)} · disponibilidade externa não verificada`;
  return moduleStateCopy(key, status, unread);
}

export function configuredCountLabel(active: number, total: number, unread: boolean): string {
  if (unread) return "CATÁLOGO AINDA NÃO CONFIRMADO";
  return `${active} DE ${total} DESTINOS CONFIGURADOS`;
}

const CATALOG_ALIASES: Record<string, string> = {
  primepass: "prime_pass",
  "prime-pass": "prime_pass",
  progresso: "progress",
  eventos: "events",
  comunidade: "community",
  "9zap": "zap",
  zap_9: "zap",
  protocolos: "protocols",
  ranking: "social",
  colecoes: "collections",
  "coleções": "collections",
  "pos-treino": "pos_treino",
  postreino: "pos_treino",
  post_workout: "pos_treino",
  feedback: "pos_treino",
};

export function canonicalCatalogKey(key: string) {
  const normalized = key.trim().toLowerCase();
  if (/^(?:smart|ajuste)[-_ ]?treino$/i.test(normalized)) return "smarttreino";
  return CATALOG_ALIASES[normalized] ?? normalized;
}
