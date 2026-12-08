// A failed import can also mean offline/CDN failure. Never assume it is a deploy.
export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk [\w-]+ failed|Unable to preload CSS/i.test(message);
}

export function createChunkRecovery(options: {
  release: string;
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  online: () => boolean;
  safe: () => boolean;
  reload: () => void;
}) {
  let attempted = false;
  return (error: unknown) => {
    if (!isChunkLoadError(error) || attempted || !options.online() || !options.safe()) return false;
    const key = `9fit:chunk-recovery:${options.release}`;
    try {
      if (options.storage.getItem(key)) return false;
      // Persist before navigation: a broken release must not cause a reload loop.
      options.storage.setItem(key, '1');
    } catch { return false; } // Without persistent loop protection, offer manual retry.
    attempted = true;
    options.reload();
    return true;
  };
}

export function recoveryUrl(href: string, release: string) {
  const url = new URL(href);
  url.searchParams.set('__nine_update', release);
  return url.href;
}
