// sw.js — Chess Club Chairperson service worker.

// Cache-first for the whole app shell, so the games install on a phone
// and play with no connection at all. No network calls are ever made
// by the games themselves; this file only serves files already cached.

// Page requests are matched ignoring the query string, so deep links
// such as chess.html?mode=demo and chess.html?mode=ai&difficulty=hard
// open the cached game page offline (the page itself reads the query
// with URLSearchParams). A navigation that misses the cache entirely
// falls back to the cached landing page instead of a browser error page.

const CACHE_NAME = 'chess-club-chairperson-v2';

const APP_SHELL = [
  './',
  'index.html',
  'chess.html',
  'xiangqi.html',
  'styles.css',
  'manifest.webmanifest',
  'js/common.js',
  'js/chess-engine.js',
  'js/chess-ui.js',
  'js/xiangqi-engine.js',
  'js/xiangqi-ui.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // Cache each file on its own: one failed entry (a redirect or a
      // transient error on './', for example) must not fail the whole
      // install and leave nothing cached for offline play.
      .then((cache) => Promise.all(
        APP_SHELL.map((url) => cache.add(url).catch(() => {})),
      ))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)),
    )).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const isPage = event.request.mode === 'navigate'
    || event.request.destination === 'document';

  event.respondWith(
    caches.match(event.request, isPage ? { ignoreSearch: true } : undefined)
      .then((cached) => cached || fetch(event.request))
      .catch(() => (isPage ? caches.match('index.html') : undefined)),
  );
});
