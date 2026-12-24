/**
 * Catálogo dos vídeos "Meu App" (Perfil > Onboardings > Conhecer o app).
 *
 * COMO PUBLICAR UM VÍDEO (sem mexer no código da tela) — escolha UMA via:
 * 1. Variável de ambiente no deploy (preferida, zero código): defina a
 *    variável do módulo e faça novo deploy. Nomes:
 *      VITE_MEU_APP_VIDEO_INICIO_SYNC
 *      VITE_MEU_APP_VIDEO_REGISTROS
 *      VITE_MEU_APP_VIDEO_TRAIN
 *      VITE_MEU_APP_VIDEO_HUB
 *      VITE_MEU_APP_VIDEO_RON
 *      VITE_MEU_APP_VIDEO_PROGRESSO
 * 2. Ou cole a URL real no campo `videoUrl` do módulo, neste arquivo.
 *
 * Formatos aceitos: arquivo https .mp4/.webm/.ogg, caminho do próprio app
 * (ex.: "/videos/inicio-sync.mp4") ou link do YouTube (watch/youtu.be/shorts),
 * que toca embutido via youtube-nocookie. Qualquer outra URL é recusada e o
 * card continua em "gravação pendente" — nunca toca destino arbitrário.
 *
 * Enquanto `videoUrl` estiver vazio e sem variável definida, o vídeo NÃO
 * existe: o card mostra o roteiro e o estado honesto "gravação pendente".
 * Não preencha com vídeo de outro tema para "completar" o card.
 */
export interface MeuAppVideoModule {
  id: string;
  title: string;
  desc: string;
  duration: string;
  /** Roteiro/tema do vídeo: o que ele vai mostrar, na ordem. */
  script: string[];
  /** O que o aluno já pode fazer hoje, antes do vídeo existir. */
  nextStep: string;
  /** COLE AQUI a URL real quando gravar (ou use a variável de ambiente). */
  videoUrl: string;
}

export const MEU_APP_VIDEOS: MeuAppVideoModule[] = [
  {
    id: "inicio-sync",
    title: "Início e SYNC",
    desc: "Como ler o Comando do dia e o score de sincronia.",
    duration: "2 min",
    script: [
      "Abrir o Início e localizar o Comando do dia.",
      "O que o score SYNC mede e o que faz ele subir ou descer.",
      "Como decidir a primeira ação do dia a partir da tela.",
    ],
    nextStep: "Abra o Início e leia o Comando de hoje antes do treino.",
    videoUrl: "",
  },
  {
    id: "registros",
    title: "Registrar treino, refeição e água",
    desc: "Os registros que alimentam o seu ciclo de dados.",
    duration: "3 min",
    script: [
      "Registrar o treino concluído e conferir se entrou no histórico.",
      "Registrar uma refeição do dia.",
      "Registrar a água e acompanhar o total do dia.",
    ],
    nextStep: "Registre a água de hoje: é o registro mais rápido para começar o ciclo.",
    videoUrl: "",
  },
  {
    id: "train",
    title: "Train: hoje, semana e protocolo",
    desc: "Como abrir, ajustar e concluir sua sessão.",
    duration: "3 min",
    script: [
      "Abrir a sessão de hoje e ler a ficha antes de começar.",
      "Ver a semana e onde o protocolo se encaixa.",
      "Ajustar a sessão quando o dia pede e concluir ao final.",
    ],
    nextStep: "Abra o Train e confira qual é a sua sessão de hoje.",
    videoUrl: "",
  },
  {
    id: "hub",
    title: "Hub e ecossistema",
    desc: "Atalhos, módulos e comunidade em um só lugar.",
    duration: "2 min",
    script: [
      "O que mora no Hub e como chegar em cada módulo.",
      "Atalhos que você vai usar toda semana.",
      "Onde fica a comunidade dentro do app.",
    ],
    nextStep: "Abra o Hub e localize os módulos que você ainda não abriu.",
    videoUrl: "",
  },
  {
    id: "ron",
    title: "RON IA",
    desc: "Perguntar, registrar sinais e usar a voz.",
    duration: "2 min",
    script: [
      "Fazer uma pergunta ao RON sobre o seu dia.",
      "Registrar um sinal (sono, dor, energia) pela conversa.",
      "Usar a voz em vez de digitar.",
    ],
    nextStep: "Pergunte ao RON como está o seu dia e registre um sinal.",
    videoUrl: "",
  },
  {
    id: "progresso",
    title: "Histórico e avaliações",
    desc: "Acompanhar evolução e registrar reavaliações.",
    duration: "3 min",
    script: [
      "Abrir o histórico e ler a sua evolução no tempo.",
      "Onde ficam as avaliações já registradas.",
      "Quando e como registrar uma reavaliação.",
    ],
    nextStep: "Abra o Histórico e confira se já existe uma avaliação registrada.",
    videoUrl: "",
  },
];

export type MeuAppVideoSource =
  | { kind: "pending" }
  | { kind: "invalid" }
  | { kind: "file"; src: string }
  | { kind: "youtube"; embedUrl: string };

const FILE_EXTENSION = /\.(mp4|webm|ogg)$/i;
const YOUTUBE_ID = /^[A-Za-z0-9_-]{6,20}$/;
const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
  "youtu.be",
]);

function youtubeId(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) return null;
  let id = "";
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0] ?? "";
  else if (url.pathname === "/watch") id = url.searchParams.get("v") ?? "";
  else {
    const match = url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/);
    id = match?.[1] ?? "";
  }
  return YOUTUBE_ID.test(id) ? id : null;
}

/**
 * Resolve a URL configurada para uma fonte tocável e segura.
 * Vazio = gravação pendente. Inválido = configurado mas recusado
 * (http, javascript:, página qualquer, id de YouTube malformado):
 * o card não toca e continua mostrando o estado pendente.
 */
export function resolveMeuAppVideo(raw: string | null | undefined): MeuAppVideoSource {
  const value = raw?.trim() ?? "";
  if (!value) return { kind: "pending" };

  // Arquivo servido pelo próprio app, ex.: "/videos/inicio-sync.mp4".
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) {
    try {
      const url = new URL(value, "https://nine.local");
      if (FILE_EXTENSION.test(url.pathname)) return { kind: "file", src: value };
    } catch {
      /* cai para inválido abaixo */
    }
    return { kind: "invalid" };
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { kind: "invalid" };
  }
  if (url.protocol !== "https:") return { kind: "invalid" };

  const id = youtubeId(url);
  if (id) return { kind: "youtube", embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0` };
  if (YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) return { kind: "invalid" };
  if (FILE_EXTENSION.test(url.pathname)) return { kind: "file", src: url.href };
  return { kind: "invalid" };
}

export type MeuAppVideoResolved = MeuAppVideoModule & { source: MeuAppVideoSource };

const envKey = (id: string) => `VITE_MEU_APP_VIDEO_${id.replace(/-/g, "_").toUpperCase()}`;

/**
 * Catálogo com a fonte resolvida. A variável de ambiente do módulo
 * (quando definida e não vazia) vence o `videoUrl` do catálogo, para
 * publicar/trocar vídeo só com deploy, sem tocar em código.
 * A tela chama com `import.meta.env`; testes passam um objeto simples.
 */
export function meuAppVideoModules(
  env: Record<string, string | undefined>,
): MeuAppVideoResolved[] {
  return MEU_APP_VIDEOS.map((module) => {
    const fromEnv = env[envKey(module.id)]?.trim();
    return { ...module, source: resolveMeuAppVideo(fromEnv || module.videoUrl) };
  });
}

export function meuAppVideosPublished(modules: MeuAppVideoResolved[]): number {
  return modules.filter((m) => m.source.kind === "file" || m.source.kind === "youtube").length;
}
