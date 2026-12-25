import { resolveMeuAppVideo, type MeuAppVideoSource } from "./meuAppVideos";

/**
 * Biblioteca de onboarding — 30 vídeos de primeiro clique (25/dez/2026).
 *
 * Regra do Roni: pagou, entrou, respondeu a ficha básica; no primeiro
 * clique em cada função, vídeo curto guiando. Mostra 1x por função,
 * pulável, nunca repete depois de visto/pulado (activation_events,
 * chave tour_<id> — a mesma do Meu App, então os 01–06 não duplicam).
 *
 * Assinatura: TREINADOR RONY em treino/guia; RONY NAPOLEÃO em negócio
 * (17 Store e planos, 28 Nexus, 29 Aulas e créditos). RON é o Rony
 * te guiando dentro do app, nunca "assistente".
 *
 * COMO PUBLICAR (os MP4 NÃO vão neste PR — ~9,6 MB de binário):
 * suba os arquivos para um storage/CDN e defina, por vídeo, a env
 *   VITE_ONBOARDING_VIDEO_<ID>   (ex.: VITE_ONBOARDING_VIDEO_DIETA)
 * Os 01–06 aceitam também a env legada VITE_MEU_APP_VIDEO_<ID>.
 * Sem env válida, nada aparece — nunca card vazio nem "em breve"
 * interrompendo o primeiro clique. Formatos: https .mp4/.webm/.ogg,
 * caminho do próprio app ou YouTube (mesma validação do Meu App).
 */
export interface OnboardingVideo {
  num: string;
  id: string;
  title: string;
  /** Rota do primeiro clique. 01 e 02 dividem /9fit/os: fila em ordem. */
  route: string;
  /** Nome do arquivo gerado (referência para subir no storage). */
  fileName: string;
  signature: "treinador-rony" | "rony-napoleao";
}

export const ONBOARDING_VIDEOS: OnboardingVideo[] = [
  { num: "01", id: "inicio-sync", title: "Início e SYNC", route: "/9fit/os", fileName: "01-inicio-sync.mp4", signature: "treinador-rony" },
  { num: "02", id: "registros", title: "Registros", route: "/9fit/os", fileName: "02-registros.mp4", signature: "treinador-rony" },
  { num: "03", id: "train", title: "Treino", route: "/9fit/train", fileName: "03-treino.mp4", signature: "treinador-rony" },
  { num: "04", id: "hub", title: "Hub", route: "/9fit/hub", fileName: "04-hub.mp4", signature: "treinador-rony" },
  { num: "05", id: "ron", title: "RON", route: "/9fit/ron", fileName: "05-ron-v2.mp4", signature: "treinador-rony" },
  { num: "06", id: "progresso", title: "Progresso", route: "/9fit/progresso", fileName: "06-progresso.mp4", signature: "treinador-rony" },
  { num: "07", id: "dieta", title: "Dieta", route: "/9fit/dieta", fileName: "07-dieta.mp4", signature: "treinador-rony" },
  { num: "08", id: "move", title: "Move", route: "/9fit/move", fileName: "08-move.mp4", signature: "treinador-rony" },
  { num: "09", id: "comunidade", title: "Comunidade", route: "/9fit/community", fileName: "09-comunidade.mp4", signature: "treinador-rony" },
  { num: "10", id: "biblioteca", title: "Biblioteca", route: "/9fit/biblioteca", fileName: "10-biblioteca.mp4", signature: "treinador-rony" },
  { num: "11", id: "healthflix", title: "HealthFlix", route: "/9fit/healthflix", fileName: "11-healthflix.mp4", signature: "treinador-rony" },
  { num: "12", id: "postura-pro", title: "Postura Pro", route: "/9fit/postura-pro", fileName: "12-postura-pro.mp4", signature: "treinador-rony" },
  { num: "13", id: "avaliacao", title: "Avaliação", route: "/9fit/avaliacao-guiada", fileName: "13-avaliacao.mp4", signature: "treinador-rony" },
  { num: "14", id: "ajuste-treino", title: "Ajuste de treino", route: "/9fit/ajuste-treino", fileName: "14-ajuste-treino.mp4", signature: "treinador-rony" },
  { num: "15", id: "pos-treino", title: "Pós-treino", route: "/9fit/pos-treino", fileName: "15-pos-treino.mp4", signature: "treinador-rony" },
  { num: "16", id: "compartilhar", title: "Compartilhar", route: "/9fit/compartilhar", fileName: "16-compartilhar.mp4", signature: "treinador-rony" },
  { num: "17", id: "store-planos", title: "Store e planos", route: "/9fit/planos", fileName: "17-store-planos.mp4", signature: "rony-napoleao" },
  { num: "18", id: "perfil", title: "Perfil", route: "/9fit/profile", fileName: "18-perfil.mp4", signature: "treinador-rony" },
  { num: "19", id: "mensagens", title: "Mensagens", route: "/9fit/mensagens", fileName: "19-mensagens.mp4", signature: "treinador-rony" },
  { num: "20", id: "notificacoes", title: "Notificações", route: "/9fit/notificacoes", fileName: "20-notificacoes.mp4", signature: "treinador-rony" },
  { num: "21", id: "acompanhamento", title: "Acompanhamento", route: "/9fit/acompanhamento", fileName: "21-acompanhamento.mp4", signature: "treinador-rony" },
  { num: "22", id: "recovery", title: "Recovery", route: "/9fit/recovery", fileName: "22-recovery.mp4", signature: "treinador-rony" },
  { num: "23", id: "elite-bio", title: "Elite Bio", route: "/9fit/elite-bio", fileName: "23-elite-bio.mp4", signature: "treinador-rony" },
  { num: "24", id: "habit-flow", title: "Habit Flow", route: "/9fit/habit-flow", fileName: "24-habit-flow.mp4", signature: "treinador-rony" },
  { num: "25", id: "planejamento", title: "Planejamento", route: "/9fit/planejamento", fileName: "25-planejamento.mp4", signature: "treinador-rony" },
  { num: "26", id: "ativacao", title: "Ativação", route: "/9fit/ativacao", fileName: "26-ativacao.mp4", signature: "treinador-rony" },
  { num: "27", id: "protocolos", title: "Protocolos", route: "/9fit/protocols", fileName: "27-protocolos.mp4", signature: "treinador-rony" },
  { num: "28", id: "nexus", title: "Nexus", route: "/9fit/nexus", fileName: "28-nexus.mp4", signature: "rony-napoleao" },
  { num: "29", id: "aulas-creditos", title: "Aulas e créditos", route: "/9fit/aulas-creditos", fileName: "29-aulas-creditos.mp4", signature: "rony-napoleao" },
  { num: "30", id: "colecoes", title: "Coleções", route: "/9fit/collections", fileName: "30-colecoes.mp4", signature: "treinador-rony" },
];

/** Chave do "visto" na conta — mesma convenção do Meu App. */
export const onboardingEventKey = (id: string) => `tour_${id.replace(/-/g, "_")}`;

const envSuffix = (id: string) => id.replace(/-/g, "_").toUpperCase();
export const onboardingEnvKey = (id: string) => `VITE_ONBOARDING_VIDEO_${envSuffix(id)}`;
const legacyEnvKey = (id: string) => `VITE_MEU_APP_VIDEO_${envSuffix(id)}`;

export type OnboardingVideoResolved = OnboardingVideo & { source: MeuAppVideoSource };

export function resolveOnboardingVideos(
  env: Record<string, string | undefined>,
): OnboardingVideoResolved[] {
  return ONBOARDING_VIDEOS.map((video) => ({
    ...video,
    source: resolveMeuAppVideo(env[onboardingEnvKey(video.id)]?.trim() || env[legacyEnvKey(video.id)]),
  }));
}

const isPublished = (v: OnboardingVideoResolved) =>
  v.source.kind === "file" || v.source.kind === "youtube";

/** Protocolos tem sub-rotas; Habit Flow tem alias antigo. Resto é exato. */
function routeMatches(video: OnboardingVideo, pathname: string): boolean {
  if (video.id === "protocolos") return pathname === video.route || pathname.startsWith(`${video.route}/`);
  if (video.id === "habit-flow") return pathname === video.route || pathname === "/9fit/habitflow";
  return pathname === video.route;
}

/**
 * Vídeo a mostrar neste primeiro clique: publicado, da rota atual e
 * ainda não visto/pulado. Fila em ordem do catálogo (01 antes do 02
 * em /9fit/os). Sem publicado ou tudo visto = null, nada interrompe.
 */
export function onboardingVideoForRoute(
  pathname: string,
  env: Record<string, string | undefined>,
  seenIds: ReadonlySet<string>,
): OnboardingVideoResolved | null {
  return (
    resolveOnboardingVideos(env).find(
      (v) => routeMatches(v, pathname) && isPublished(v) && !seenIds.has(v.id),
    ) ?? null
  );
}

export function onboardingVideosPublished(env: Record<string, string | undefined>): number {
  return resolveOnboardingVideos(env).filter(isPublished).length;
}
