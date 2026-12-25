import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const BG = '#16232D';
export default defineConfig({
  // percorsi relativi: funziona in qualsiasi cartella o dominio
  base: './',
  define: { __APP_VERSION__: JSON.stringify('1.1.0') },
  build: { target: ['safari16', 'es2022'], sourcemap: false },
  plugins: [
    react(),
    {
      name: 'strip-external-urls',
      apply: 'build',
      renderChunk(code) {
        return { code: code.replace(/https?:\/\/(?!www\.w3\.org\/)[^\s"'`)<>\\${}]+/g, ''), map: null };
      },
    },
    VitePWA({
      strategies: 'generateSW',
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: 'Scoreboard', short_name: 'Scoreboard', lang: 'it', dir: 'ltr',
        description: 'Saldo, vincite, perdite e andamento delle tue giocate, solo sul tuo telefono.',
        start_url: './', scope: './', id: './', display: 'standalone', orientation: 'portrait',
        background_color: BG, theme_color: BG,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2,webmanifest}', 'tesseract/**/*'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: false,
        skipWaiting: false,
      },
    }),
  ],
});
