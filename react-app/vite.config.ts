import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves this project under /OhioLearningInstitutions/
export default defineConfig({
  base: '/OhioLearningInstitutions/',
  define: {
    // Injected at build time; ISO string of when `vite build` ran.
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Ohio Learning Institutions',
        short_name: 'OH Learning',
        description: 'Interactive map of Ohio universities, colleges, community colleges, and branch campuses.',
        theme_color: '#002868',
        background_color: '#f0f4f8',
        display: 'standalone',
        scope: '/OhioLearningInstitutions/',
        start_url: '/OhioLearningInstitutions/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,png,json}'],
        runtimeCaching: [
          {
            // Ohio OSIP aerial tiles (vendor/basemaps), cached so the aerial
            // keeps working offline once an area has been viewed.
            urlPattern: ({ url }) => /^https:\/\/maps\.ohio\.gov\/.*\/osip_most_current_cache\//.test(String(url)),
            handler: 'CacheFirst',
            options: {
              cacheName: 'osip-tiles',
              expiration: { maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 14 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // CARTO label tiles drawn over the aerial (hybrid).
            urlPattern: ({ url }) => /basemaps\.cartocdn\.com/.test(String(url)),
            handler: 'CacheFirst',
            options: {
              cacheName: 'carto-tiles',
              expiration: { maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 14 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/.*\.tile\.openstreetmap\.org\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'osm-tiles',
              expiration: { maxEntries: 500, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ],
});
