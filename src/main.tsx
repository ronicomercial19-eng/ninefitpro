import { installResponsiveViewport } from "./lib/responsiveViewport";
import "./styles/responsive-viewport.css";
import React from 'react'
import { createRoot } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import { ThemeProvider } from 'next-themes'
import App from './App.tsx'
import './index.css'
import './styles/orange-palette.css'
import './styles/touch-feedback.css'
import './styles/experience-theme.css'
import './styles/brand-nine.css'
import './styles/student-art-direction.css'
import { initializeCapacitor } from "./utils/capacitor";
import { installChunkRecovery } from './lib/installChunkRecovery';

const removeChunkRecovery = installChunkRecovery();
if (import.meta.hot) import.meta.hot.dispose(removeChunkRecovery);

// Attribution is lazy and diagnostic-only; it never blocks login or sends form data.
if (import.meta.env.PROD) void import('./lib/webVitals').then(m => m.installWebVitals()).catch(() => {});

const removeViewportListeners = installResponsiveViewport();
if (import.meta.hot) import.meta.hot.dispose(removeViewportListeners);

// Initialize Capacitor plugins
initializeCapacitor();

// iOS Safari só aplica :active em toque se existir um listener de touchstart no documento
// (necessário pro feedback interno de toque em cards/botões).
document.addEventListener('touchstart', () => {}, { passive: true });

// Register the PWA service worker only in production-capable browsers.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  let controlled = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    // A new worker no longer force-activates over open tabs. If activation occurs,
    // notify the UI; an in-progress form must never be discarded by a reload.
    if (controlled) window.dispatchEvent(new Event('9fit:update-available'));
    controlled = true;
  });

  const checkForUpdate = async () => {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration?.update();
    } catch { /* A próxima abertura também verifica a versão. */ }
  };
  window.addEventListener("load", () => {
    void caches.delete('supabase-cache').catch(() => {});
    void checkForUpdate();
    window.setInterval(() => void checkForUpdate(), 5 * 60_000);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) void checkForUpdate();
    });
  });
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <HelmetProvider>
      {/* QA (15/09): SettingsPage > Aparência tinha botões de tema sem onClick,
          e next-themes já era dependência (usada só pelo Sonner) mas nunca
          teve um ThemeProvider real montado. index.css já define .light
          completo — só faltava isso pra funcionar de verdade. */}
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
        <App />
      </ThemeProvider>
    </HelmetProvider>
  </React.StrictMode>
);
