// Service worker: offline-first app shell.
// Verhoog CACHE_VERSION bij elke release zodat telefoons de nieuwe bestanden ophalen.
const CACHE_VERSION = 'vicefit-v3';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/config.js',
  './js/store.js',
  './js/calc.js',
  './js/coach.js',
  './js/ui.js',
  './js/summary.js',
  './js/history.js',
  './js/game.js',
  './js/views/training.js',
  './js/views/stats.js',
  './js/views/checkin.js',
  './js/views/backup.js',
  './js/views/rank.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_VERSION).then((c) => c.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Stale-while-revalidate voor eigen bestanden; overige requests (toekomstige API) gaan gewoon naar het netwerk.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE_VERSION).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const network = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
