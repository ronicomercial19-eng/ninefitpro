const routes = new Set(['/', '/9fit', '/9fit/login', '/auth', '/login', '/9fit/os', '/9fit/hub', '/9fit/train', '/9fit/nutri', '/app']);
export function performanceRoute(pathname: string) {
  // No user IDs, emails, query strings, tokens, or dynamic path segments.
  return routes.has(pathname) ? pathname : pathname.startsWith('/app/') ? '/app/:page' : pathname.startsWith('/9fit/') ? '/9fit/:page' : '/:page';
}
export function performanceTarget(node: unknown) {
  const tag = (node as { tagName?: unknown } | null)?.tagName;
  return typeof tag === 'string' && /^[A-Z]{1,16}$/.test(tag) ? tag.toLowerCase() : null;
}
