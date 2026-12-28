import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from '@tanstack/react-router';
import { getRouter } from './router';
import { Capacitor } from '@capacitor/core';
import '@/styles.css';
import { enableInstantAppUpdates } from '@/lib/instantUpdate';
import { installStudentAuthFetch } from '@/lib/studentAuth';

// Attach the student session token to our own /api/ calls before anything renders.
installStudentAuthFetch();

// Ensure this is a client-side SPA, not SSR
if (typeof window === 'undefined') {
  throw new Error('Client entry point should not run on server');
}

// Set up global context for safe access
Object.defineProperty(window, '__TANSTACK_ROUTER_SSR__', {
  value: false,
  writable: false,
});

Object.defineProperty(window, '__RUNTIME_CONTEXT__', {
  value: { isServer: false },
  writable: true,
  configurable: true,
});

// Ensure global objects are defined before rendering
(window as any).__CAPACITOR_REQUEST_HANDLER__ ??= null;
(window as any).__SSR_CONTEXT__ ??= { isServer: false };

const router = getRouter();
const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element not found. Check index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);

// The Android app carries its own files, so it updates by installing a new version.
const isNativeApp = Capacitor.isNativePlatform();
if (!isNativeApp) enableInstantAppUpdates();

// Service worker and Capacitor initialization
setTimeout(() => {
  document.getElementById('app-splash')?.classList.add('app-splash--hidden');
}, 450);

const isLocalDevHost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

// Offline support: the service worker caches the app shell so the app 
// opens without internet and downloaded PDFs can be read. Skipped for the local dev server,
// and in the Android app, where every file is already on the phone.
if ('serviceWorker' in navigator && import.meta.env.PROD && !isNativeApp) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        // Hand over the build files this page already loaded, so they work offline right away.
        const urls = performance.getEntriesByType('resource').map((entry) => entry.name)
          .concat(Array.from(document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>('script[src], link[rel="stylesheet"], link[rel="modulepreload"]'))
            .map((el) => (el as HTMLScriptElement).src || (el as HTMLLinkElement).href))
          .filter((url) => url && url.startsWith(window.location.origin + '/assets/'));
        registration.active?.postMessage({ type: 'CACHE_URLS', urls: Array.from(new Set(urls)) });
      })
      .catch((error) => console.warn('Service worker registration failed:', error));
  });
} else if ('serviceWorker' in navigator && isLocalDevHost) {
  // Dev server: make sure no worker serves stale files.
  navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister())).catch(() => {});
}


