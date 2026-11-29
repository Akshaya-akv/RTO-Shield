/**
 * RTO-Shield Zero-Cache Pass-Through Service Worker
 * Strictly pass-through: NEVER caches assets, HTML, or API responses.
 * Guarantees Vercel continuous deployment updates appear immediately with zero stale cache.
 */

self.addEventListener("install", (event) => {
  // Activate immediately without waiting for existing tabs to close
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  // Flush all legacy browser caches completely
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => Promise.all(cacheNames.map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

// Pure pass-through fetch handler: guarantees fresh network responses always
self.addEventListener("fetch", (event) => {
  event.respondWith(fetch(event.request));
});
