import { EMBEDDED_APPS } from '../data/ecosystemApps';
import { COMMUNITY_URL } from './communityUrl';
import { EVENTS_URL, ACADEMY_URL, STORE_URL, STORE_CLOTHING_URL } from './moduleUrls';

const approvedHosts = new Set([
  ...Object.values(EMBEDDED_APPS).filter(app => app.url).map(app => new URL(app.url).hostname),
  'ninefoodss.lovable.app', '9foods.lovable.app', '9recovery.lovable.app',
  new URL(COMMUNITY_URL).hostname, new URL(EVENTS_URL).hostname, new URL(ACADEMY_URL).hostname,
  new URL(STORE_URL).hostname, new URL(STORE_CLOTHING_URL).hostname,
]);

export function safeExternalAppUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || !approvedHosts.has(url.hostname) || (url.port && url.port !== '443')) return null;
    // Never carry credentials from the host app into another origin.
    for (const key of [...url.searchParams.keys()]) if (/token|authorization|password|secret/i.test(key)) url.searchParams.delete(key);
    url.hash = '';
    return url.toString();
  } catch { return null; }
}
