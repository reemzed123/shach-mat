import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'LICENSE.txt'],
      manifest: {
        name: 'אקדמיית שחמט',
        short_name: 'אקדמיית שחמט',
        description: 'בית ספר אינטראקטיבי ללימוד שחמט בעברית',
        lang: 'he',
        dir: 'rtl',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f4f6f8',
        theme_color: '#1f4e5f',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // everything needed to run offline is precached on first load (engine WASM added in phase 2)
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm,txt}'],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
      },
    }),
  ],
  test: process.env.SLOW
    ? { include: ['tests/slow/**/*.slow.test.ts'], testTimeout: 120000 }
    : { include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'], exclude: ['tests/slow/**'] },
} as never);
