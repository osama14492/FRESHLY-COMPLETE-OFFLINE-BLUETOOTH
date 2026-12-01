import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

function cleanupStaleDevServiceWorkers() {
  try {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) =>
        Promise.all(
          regs
            .filter((r) => {
              const url =
                r.active?.scriptURL ||
                r.waiting?.scriptURL ||
                r.installing?.scriptURL ||
                '';
              return url.includes('dev-sw.js') || url.includes('workbox');
            })
            .map((r) => r.unregister())
        )
      )
      .catch(() => {});

    if (typeof caches !== 'undefined') {
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k.includes('workbox'))
              .map((k) => caches.delete(k))
          )
        )
        .catch(() => {});
    }
  } catch {
    // Ignore ServiceWorker/Caches denial inside sandboxed or cookie-blocked iframes
  }
}

cleanupStaleDevServiceWorkers();

try {
  const isTopLevelWindow = typeof window !== 'undefined' && window.self === window.top;
  if (!import.meta.env.DEV && isTopLevelWindow) {
    registerSW({ immediate: true });
  }
} catch {
  // Ignore SW registration errors in restricted contexts
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
