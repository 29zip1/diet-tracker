import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as {
  version: string;
};

// Caminho base do GitHub Pages: https://<conta>.github.io/diet-tracker/
const BASE = '/diet-tracker/';

export default defineConfig({
  base: BASE,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    pool: 'forks',
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // "prompt": o app nunca atualiza sozinho; você confirma.
      registerType: 'prompt',
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        name: 'Diet Tracker',
        short_name: 'Diet Tracker',
        description: 'Registro de refeições, calorias e macros. Funciona sem internet.',
        lang: 'pt-BR',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#FFFFFF',
        theme_color: '#FFFFFF',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Tudo fica guardado no iPhone, inclusive a tabela TBCA e o leitor de código de barras.
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest,json,wasm}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        // O leitor de foto da tabela (5 MB) só é baixado quando usado, e aí fica guardado.
        globIgnores: ['ocr/**'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith(`${BASE}ocr/`),
            handler: 'CacheFirst',
            options: { cacheName: 'leitor-foto', expiration: { maxEntries: 10 } },
          },
        ],
        navigateFallback: `${BASE}index.html`,
      },
    }),
  ],
});
