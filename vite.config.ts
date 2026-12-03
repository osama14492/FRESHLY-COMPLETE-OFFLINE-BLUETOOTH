import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  const rawBase = process.env.VITE_BASE_PATH?.trim() || '/';
  const withLeading = rawBase.startsWith('/') ? rawBase : `/${rawBase}`;
  const normalizedBase = withLeading.endsWith('/') ? withLeading : `${withLeading}/`;

  const pwaManifest = {
    id: normalizedBase,
    name: 'FRESHLY · Premier Beveridge Co',
    short_name: 'FRESHLY',
    description:
      'FRESHLY Premier Beveridge Co — Good Drinks... Good Mood. 5-language QR ordering, smart inventory, and EGP/EUR/USD thermal billing.',
    theme_color: '#06283D',
    background_color: '#F4FAFC',
    display: 'standalone' as const,
    start_url: normalizedBase,
    scope: normalizedBase,
    icons: [
      {
        src: `${normalizedBase}pwa-192x192.png`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `${normalizedBase}pwa-512x512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `${normalizedBase}pwa-maskable-512x512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };

  return {
    base: normalizedBase,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'icon.svg', 'apple-touch-icon.png', 'sw-notifications.js'],
        manifest: pwaManifest,
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/__/, /^\/api/],
          importScripts: [`${normalizedBase}sw-notifications.js`],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,webp,woff,woff2}'],
          globIgnores: ['**/assets/aistudio/**', 'assets/aistudio/**'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          // Always disable vite-plugin-pwa's dev SW injector to prevent stale Workbox caches
          // and `import.meta.hot.send` crashes inside AI Studio preview iframes.
          enabled: false,
          type: 'module',
        },
      }),
      // Serve manifest.webmanifest in dev and purge any previously cached dev-sw.js registrations.
      {
        name: 'serve-manifest-and-purge-dev-sw',
        apply: 'serve',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            if (req.url === '/manifest.webmanifest') {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/manifest+json');
              res.end(JSON.stringify(pwaManifest, null, 2));
              return;
            }
            if (req.url?.startsWith('/dev-sw.js') || req.url?.startsWith('/sw.js')) {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/javascript');
              res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
              res.setHeader('Service-Worker-Allowed', '/');
              res.end(
                "self.addEventListener('install', () => { self.skipWaiting(); });\n" +
                  "self.addEventListener('activate', (event) => {\n" +
                  "  event.waitUntil((async () => {\n" +
                  "    try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch {}\n" +
                  "    await self.registration.unregister();\n" +
                  "  })());\n" +
                  "});"
              );
              return;
            }
            next();
          });
        },
        transformIndexHtml(html) {
          if (html.includes('rel="manifest"')) return html;
          return html.replace('</head>', '  <link rel="manifest" href="/manifest.webmanifest" />\n  </head>');
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 900,
      rolldownOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
              return 'vendor-firebase';
            }
            if (
              id.includes('node_modules/react') ||
              id.includes('node_modules/react-dom') ||
              id.includes('node_modules/lucide-react') ||
              id.includes('node_modules/qrcode.react')
            ) {
              return 'vendor-ui';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
