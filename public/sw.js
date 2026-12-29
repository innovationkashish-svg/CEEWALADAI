// Keeps CEE Wala Dai usable without internet: the app shell, its build files and the PDF reader's assets.
const CACHE = 'cee-wala-dai-v3';
const SHELL = '/';
const OFFLINE = '/offline.html';
const CORE = [SHELL, OFFLINE, '/manifest.webmanifest', '/logo.webp', '/favicon.png', '/icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  // Only our own older versions: other caches on this address (downloaded PDFs) are left alone.
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('cee-wala-dai-v') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

const save = (request, response) => {
  if (response.ok && response.type === 'basic') {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
  }
  return response;
};

// The page sends the build files it loaded before this worker took over.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'CACHE_URLS' || !Array.isArray(event.data.urls)) return;
  event.waitUntil(caches.open(CACHE).then((cache) => Promise.allSettled(event.data.urls.map((url) => cache.add(url)))));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate' && !url.pathname.includes('.')) {
    // Every screen is the same page, so the saved home page opens any of them offline.
    event.respondWith(
      fetch(request)
        .then((response) => { if (response.ok) save(SHELL, response); return response; })
        .catch(async () => (await caches.match(SHELL)) || caches.match(OFFLINE))
    );
    return;
  }

  // Build files have their content hash in the name, so a saved copy is never out of date.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => save(request, response))));
    return;
  }

  event.respondWith(
    fetch(request).then((response) => save(request, response))
      .catch(async () => (await caches.match(request)) || Response.error())
  );
});
