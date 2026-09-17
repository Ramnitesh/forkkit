const CACHE_NAME = "indocia-pwa-v1";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);

  // Never cache APIs.
  if (url.pathname.startsWith("/api/")) {
    return;
  }

  // Never interfere with Next.js internals.
  if (url.pathname.startsWith("/_next/")) {
    return;
  }

  event.respondWith(fetch(request).catch(() => caches.match(request)));
});
