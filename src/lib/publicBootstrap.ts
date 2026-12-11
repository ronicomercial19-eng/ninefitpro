import { readIncomingAuth } from './authTokens';

// Auth callbacks and payment returns still complete the existing session flow.
export function canRenderLoginImmediately(href: string) {
  const url = new URL(href);
  return ['/9fit', '/9fit/login', '/login', '/auth'].includes(url.pathname)
    && readIncomingAuth(href).kind === 'none'
    && !url.searchParams.has('code')
    && !url.searchParams.has('error')
    && !url.hash.includes('error=');
}
