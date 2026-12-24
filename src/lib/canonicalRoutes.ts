/**
 * Uma porta por função (checklist nota 9, Bloco 6).
 *
 * Cada função do aluno tem UMA rota canônica. As rotas antigas continuam
 * registradas no App.tsx só como redirect (link velho não quebra) e nenhuma
 * entrada do app aponta para elas.
 *
 * - Assinatura: /9fit/planos (era primepass/planos/prime/premium/billing,
 *   cinco rotas para a mesma tela). Prime não é produto: sem gate novo, sem
 *   checkout Prime, sem preço — a tela é a assinatura do 9FIT PRO.
 * - Nutrição: /9fit/dieta (era dieta/foods/kitchen). O 9Foods/9Kitchen
 *   externos continuam acessíveis como seção dentro da Dieta.
 * - Comunidade: /9fit/community (era social/community/entrada/community).
 *   O ranking (antigo /9fit/social) vira seção dentro da Comunidade.
 */
export const ASSINATURA_ROUTE = "/9fit/planos";
export const NUTRICAO_ROUTE = "/9fit/dieta";
export const COMUNIDADE_ROUTE = "/9fit/community";

interface LegacyRedirect {
  to: string;
  /** Âncora da seção que herdou a função, quando o link não traz hash. */
  defaultHash?: string;
}

export const LEGACY_ROUTE_REDIRECTS: Record<string, LegacyRedirect> = {
  "/9fit/primepass": { to: ASSINATURA_ROUTE },
  "/9fit/prime": { to: ASSINATURA_ROUTE },
  "/9fit/premium": { to: ASSINATURA_ROUTE },
  "/9fit/billing": { to: ASSINATURA_ROUTE },
  "/9fit/foods": { to: NUTRICAO_ROUTE, defaultHash: "#apps-alimentacao" },
  "/9fit/kitchen": { to: NUTRICAO_ROUTE, defaultHash: "#apps-alimentacao" },
  "/9fit/social": { to: COMUNIDADE_ROUTE, defaultHash: "#ranking" },
  "/9fit/community/entrada": { to: COMUNIDADE_ROUTE },
};

/**
 * Destino do redirect de uma rota antiga, preservando query (?plan=…) e
 * hash do link original. Retorna null para rota que não é legada.
 */
export function canonicalRedirectTarget(
  pathname: string,
  search = "",
  hash = "",
): string | null {
  const redirect = LEGACY_ROUTE_REDIRECTS[pathname];
  if (!redirect) return null;
  return `${redirect.to}${search}${hash || redirect.defaultHash || ""}`;
}
