export type RenderFailure = "module_load" | "render";

export function classifyRenderFailure(error: unknown): RenderFailure {
  const value = error instanceof Error ? error.name + " " + error.message : String(error ?? "");
  return /ChunkLoadError|Loading (?:CSS )?chunk .+ failed|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i.test(value)
    ? "module_load" : "render";
}

// This identifier is for diagnostics and does not authorize any operation.
export function createErrorReference(): string {
  try {
    if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  } catch { /* Some embedded browsers restrict crypto. */ }
  return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
}

/**
 * Código amigável exibido ao usuário no error boundary (item 3.6).
 * Derivado de forma estável do UUID de telemetria, sem expô-lo:
 * o UUID completo vai só para a telemetria (clientErrorReport), e o
 * código curto permite cruzar o relato do usuário com esse registro.
 */
export function friendlyErrorCode(errorId: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < errorId.length; i++) {
    hash ^= errorId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const suffix = hash.toString(36).toUpperCase().padStart(6, "0").slice(-6);
  return `NINE-${suffix}`;
}

export function recoveryUrl(href: string, stamp: number): string {
  const url = new URL(href);
  url.searchParams.set("__app_recovery", String(stamp));
  return url.toString();
}

export async function recoverApplication(kind: RenderFailure): Promise<void> {
  // A worker can keep serving an HTML shell whose hashed chunks were removed
  // during deployment. Unregister before navigating so the next document can
  // obtain the current shell. Persisted app data and caches remain untouched.
  try {
    if ("serviceWorker" in navigator) {
      await Promise.race([
        (async () => {
          const registration = await navigator.serviceWorker.getRegistration();
          await registration?.unregister();
        })(),
        new Promise<void>(resolve => window.setTimeout(resolve, 2500)),
      ]);
    }
  } catch { /* Navigation can still recover without a service worker. */ }
  window.location.replace(recoveryUrl(window.location.href, Date.now()));
}

export function shouldAutoRecover(): boolean {
  try {
    const key = "9fit:module-recovery";
    const last = Number(window.sessionStorage.getItem(key) || 0);
    if (Date.now() - last < 60_000) return false;
    window.sessionStorage.setItem(key, String(Date.now()));
    return true;
  } catch {
    // Storage may be unavailable in embedded browsers. Avoid reload loops.
    return false;
  }
}

export function removeRecoveryMarker(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("__app_recovery")) return;
  url.searchParams.delete("__app_recovery");
  window.history.replaceState(window.history.state, "", url.toString());
}
