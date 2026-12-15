import { appUpdate } from './appUpdate';
import { createChunkRecovery } from './chunkRecovery';

export function installChunkRecovery() {
  let edited = false;
  const markEdited = () => { edited = true; };
  document.addEventListener('input', markEdited, { capture: true });
  const recover = createChunkRecovery({
    release: __APP_RELEASE__,
    storage: {
      getItem: key => sessionStorage.getItem(key),
      setItem: (key, value) => sessionStorage.setItem(key, value),
    },
    online: () => navigator.onLine,
    // Only unattended entry pages may recover automatically. Never discard a form/workout.
    safe: () => !edited && ['/9fit', '/9fit/login', '/login', '/auth'].includes(location.pathname),
    reload: () => appUpdate.requestReload(),
  });
  const onError = (event: Event) => {
    recover((event as Event & { payload?: unknown }).payload);
    // Do not preventDefault: persistent/offline failures must reach the error UI.
  };
  window.addEventListener('vite:preloadError', onError);
  return () => {
    document.removeEventListener('input', markEdited, { capture: true });
    window.removeEventListener('vite:preloadError', onError);
  };
}

