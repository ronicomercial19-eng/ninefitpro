import { execFileSync } from "node:child_process";
import { defineConfig, type Plugin } from "vite";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from 'vite-plugin-pwa';

const commitSha = (() => {
  const configured = process.env.GITHUB_SHA || process.env.VERCEL_GIT_COMMIT_SHA || process.env.COMMIT_REF;
  if (configured && /^[a-f0-9]{40}$/i.test(configured)) return configured;
  try { return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; }
})();
const release = commitSha || new Date().toISOString();

export default defineConfig(async ({ mode, command }) => ({
  define: {
    __APP_RELEASE__: JSON.stringify(release),
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
  },
  plugins: [
    {
      name: "app-release",
      apply: "build",
      generateBundle() {
        this.emitFile({ type: "asset", fileName: "release.json", source: JSON.stringify({ release, commit: commitSha, builtAt: new Date().toISOString() }) });
      },
    } satisfies Plugin,
    // SWC provides fast refresh in development. Production TSX is transformed
    // by Vite/esbuild, avoiding a native SWC dependency in the release build.
    command === 'serve' && (await import("@vitejs/plugin-react-swc")).default(),
    mode === 'development' && componentTagger(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        name: '9FIT PRO - Plataforma de Treinos',
        short_name: '9FIT',
        description: 'Plataforma completa de treinamento personalizado',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/9fit/os',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable'
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ],
        shortcuts: [
          {
            name: 'Registrar refeição',
            short_name: 'Refeição',
            url: '/9fit/dieta?action=log',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }]
          },
          {
            name: 'Iniciar treino',
            short_name: 'Treino',
            url: '/9fit/train',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }]
          },
          {
            name: 'Correr',
            short_name: 'Correr',
            url: '/9fit/move',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }]
          },
          {
            name: 'Registrar água',
            short_name: 'Água',
            url: '/9fit/dieta?action=water#hydration',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }]
          },
          {
            name: 'Falar com o RON IA',
            short_name: 'RON IA',
            url: '/9fit/ron',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }]
          },
        ]
      },
      workbox: {
        importScripts: ['/push-events.js'],
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        // HTML must come from the deployment that owns its hashed chunks.
        // A precached index can outlive the assets after a new deployment.
        navigateFallback: null,
        globPatterns: ['**/*.{css,ico}', 'assets/index-*.js', 'icons/*.png'],
        maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
        runtimeCaching: [{
          urlPattern: ({ request, url }) => request.mode === 'navigate' && !url.search && !/^\/(?:~oauth|auth|reset-password)/.test(url.pathname),
          handler: 'NetworkFirst',
          options: {
            cacheName: '9fit-navigation-v2',
            cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: 30, maxAgeSeconds: 24 * 60 * 60 },
          },
        }, {
          urlPattern: /\/assets\/[^/?]+\.js$/,
          handler: 'CacheFirst',
          options: {
            cacheName: '9fit-route-js-v1',
            cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: 120, maxAgeSeconds: 7 * 24 * 60 * 60 }
          }
        }]
      }
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    // Sem manualChunks manuais: separar react/react-dom em um chunk fixo quebrava a
    // ordem de inicialização entre os chunks (tela branca / "Cannot read properties of undefined").
    // O Rollup faz o code-splitting automático com ordem correta.
    chunkSizeWarningLimit: 1000
  }
}));
