// sw.js — Chess Club Chairperson service worker.
// Cache-first for the whole app shell, so the games install on a phone
// and play with no connection at all. No network calls are ever made
// by the games themselves; this file only serves files already cached.
const CACHE_NAME = 'chess-club-chairperson-v1';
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
      .then((cache) => cache.addAll(APP_SHELL))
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
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request)),
  );
});
