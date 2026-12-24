import { EMBEDDED_APPS } from '../data/ecosystemApps';
import { COMMUNITY_URL } from './communityUrl';
import { EVENTS_URL, ACADEMY_URL, STORE_URL, STORE_CLOTHING_URL } from './moduleUrls';

/**
 * Fio único dos módulos externos do ecossistema.
 *
 * A URL vem do banco (`api_connectors.iframe_url`, `physio_modules.iframe_url`
 * ou `cta_route` externo) e só abre se passar nesta allowlist: https, sem
 * credencial na URL, porta 443 e host conhecido ou configurado. Host novo
 * entra sem código pela variável de ambiente do deploy
 * `VITE_ECOSYSTEM_IFRAME_HOSTS` (hosts separados por vírgula, ex.:
 * "app.exemplo.com,outro.exemplo.com") — nunca por URL arbitrária do banco.
 * Sem URL aprovada o destino é null e a tela mostra o estado honesto.
 */
const approvedHosts = new Set([
  ...Object.values(EMBEDDED_APPS).filter(app => app.url).map(app => new URL(app.url).hostname),
  'ninefoodss.lovable.app', '9foods.lovable.app', '9recovery.lovable.app',
  // Loja oficial própria (conector store_9fit no banco): a allowlist não
  // pode rejeitar a própria loja.
  'ninefit.lovable.app',
  new URL(COMMUNITY_URL).hostname, new URL(EVENTS_URL).hostname, new URL(ACADEMY_URL).hostname,
  new URL(STORE_URL).hostname, new URL(STORE_CLOTHING_URL).hostname,
]);

/** Política única do iframe externo (EcoEmbed e EcosystemOverlay). */
export const EXTERNAL_IFRAME_SANDBOX =
  'allow-scripts allow-same-origin allow-forms allow-popups allow-presentation';
export const EXTERNAL_IFRAME_ALLOW = 'autoplay; fullscreen; clipboard-write';

const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/**
 * Lê hosts configurados (ex.: VITE_ECOSYSTEM_IFRAME_HOSTS). Só hostname puro:
 * esquema, caminho, porta, curinga e host sem domínio são recusados, para a
 * configuração não virar uma porta para iframe arbitrário.
 */
export function parseConfiguredHosts(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const hosts = new Set<string>();
  for (const part of raw.split(/[\s,;]+/)) {
    const host = part.trim().toLowerCase().replace(/\.$/, '');
    if (host && HOSTNAME.test(host)) hosts.add(host);
  }
  return [...hosts];
}

function configuredHostsFromEnv(): string[] {
  // import.meta.env só existe no Vite; em teste (node) fica vazio.
  const raw = import.meta.env?.VITE_ECOSYSTEM_IFRAME_HOSTS as string | undefined;
  return parseConfiguredHosts(raw);
}

export function safeExternalAppUrl(
  raw: string | null | undefined,
  extraHosts: readonly string[] = configuredHostsFromEnv(),
): string | null {
  if (!raw?.trim()) return null;
  try {
    const url = new URL(raw.trim());
    const hostApproved =
      approvedHosts.has(url.hostname) || parseConfiguredHosts(extraHosts.join(',')).includes(url.hostname);
    if (url.protocol !== 'https:' || url.username || url.password || !hostApproved || (url.port && url.port !== '443')) return null;
    // Never carry credentials from the host app into another origin.
    for (const key of [...url.searchParams.keys()]) {
      if (/token|authorization|password|secret|api[-_]?key/i.test(key)) url.searchParams.delete(key);
    }
    url.hash = '';
    return url.toString();
  } catch { return null; }
}
