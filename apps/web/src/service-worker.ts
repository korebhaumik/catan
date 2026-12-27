/// <reference lib="webworker" />

import { base, build, files, version } from '$service-worker';

const worker = globalThis as unknown as ServiceWorkerGlobalScope;
const cachePrefix = `catan-shell:${base}:`;
const cacheName = cachePrefix + version;
const pages = new Set(['/', '/play', '/online'].map((path) => base + path));
// The detailed isometric pictures are large and only sharpen an enlarged map, so they are fetched when needed.
const assets = new Set([
  ...build.filter((path) => !/-sharp\.[^/]+\.png$/.test(path)),
  ...files.filter((path) => path === `${base}/manifest.webmanifest` || path.startsWith(`${base}/icons/`)),
]);

worker.addEventListener('install', (event) => {
  // Cache only public routes and build assets. Room state and credentials travel over WebSocket.
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(
    [...pages, ...assets].map((path) => new Request(path, { cache: 'reload', credentials: 'omit' })),
  )));
});

worker.addEventListener('activate', (event) => {
  // The browser waits until old tabs close before activating an update.
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(cachePrefix) && name !== cacheName) await caches.delete(name);
    }
    await worker.clients.claim();
  })());
});

worker.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== worker.location.origin) return;

  // Serve each cached HTML shell with the matching version of its hashed assets.
  // Query parameters are read by the client. Keep names and invite codes out of the cache keys.
  const path = url.pathname;
  const cached = request.mode === 'navigate' ? pages.has(path) : !url.search && assets.has(path);
  if (cached) event.respondWith(caches.match(path, { cacheName }).then((response) => response ?? fetch(request)));
});
