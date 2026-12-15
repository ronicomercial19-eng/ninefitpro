import { recoveryUrl } from './chunkRecovery';

export function createAppUpdateCoordinator(reload: () => void, deferred: () => void = () => {}) {
  let holds = 0;
  let pending = false;
  let reloading = false;

  const apply = () => {
    if (reloading) return;
    reloading = true;
    pending = false;
    reload();
  };

  return {
    hold() {
      holds += 1;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        holds = Math.max(0, holds - 1);
        if (holds === 0 && pending) apply();
      };
    },
    requestReload() {
      if (holds === 0) apply();
      else {
        pending = true;
        deferred();
      }
    },
    isPending() { return pending; },
  };
}

export const appUpdate = createAppUpdateCoordinator(
  () => window.location.replace(recoveryUrl(window.location.href, __APP_RELEASE__)),
  () => window.dispatchEvent(new Event('9fit:update-deferred')),
);
