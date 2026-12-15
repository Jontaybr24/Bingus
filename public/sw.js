// Service Worker for Bingus PWA: enables installing as a standalone app and caches the static shell.
'use strict';

const CACHE = 'bingus-shell-v1';
const SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/version.json',
  '/img/blue-curtain.jpg',
  '/img/icon-192.png',
  '/img/icon-512.png',
  '/img/apple-touch-icon.png',
  '/img/icon.svg',
  '/css/base.css',
  '/css/header.css',
  '/css/widgets.css',
  '/css/common.css',
  '/css/auth.css',
  '/css/lobby.css',
  '/css/game.css',
  '/css/modal.css',
  '/css/gm.css',
  '/css/version.css',
  '/css/responsive.css',
  '/js/core.js',
  '/js/bingo.js',
  '/js/modal.js',
  '/js/version.js',
  '/js/pwa.js',
  '/js/account.js',
  '/js/router.js',
  '/js/auth.js',
  '/js/lobby.js',
  '/js/archive.js',
  '/js/friends.js',
  '/js/view.js',
  '/js/create.js',
  '/js/join.js',
  '/js/game.js',
  '/js/tile.js',
  '/js/gm.js',
  '/js/main.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Never cache live API data — always hit the network so game state stays fresh.
  if (url.pathname.startsWith('/api/')) return;

  // Network-first with cache fallback for the app shell (stays up-to-date while working cleanly offline/on flaky networks).
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('/index.html')))
  );
});
