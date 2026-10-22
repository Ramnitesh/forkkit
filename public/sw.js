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

  /*
   * Never touch cross-origin requests. Supabase auth, Cloudinary uploads
   * and any third-party call are none of this worker's business, and they
   * can never match this origin's cache - intercepting them only creates
   * the chance to hand respondWith() a non-Response.
   */
  if (url.origin !== self.location.origin) {
    return;
  }

  // Never cache APIs.
  if (url.pathname.startsWith("/api/")) {
    return;
  }

  // Never interfere with Next.js internals.
  if (url.pathname.startsWith("/_next/")) {
    return;
  }

  /*
   * Network-first with a cache fallback for the offline case.
   *
   * The fallback MUST resolve to a Response. `caches.match()` resolves to
   * `undefined` on a miss, and respondWith() throws
   * "TypeError: Failed to convert value to 'Response'" for anything that
   * does not convert - so a bare `.catch(() => caches.match(request))`
   * crashes the fetch handler every time the network fails and nothing is
   * cached. That is what produced intermittent unhandled rejections on the
   * login page, where Supabase's cross-origin auth GETs fail and can
   * never match this origin's cache anyway.
   */
  event.respondWith(
    fetch(request)
      .then((response) => {
        /*
         * Only same-origin, basic, successful responses are worth keeping.
         * Opaque and error responses are cached as-is by some browsers and
         * would be replayed as failures later.
         */
        const cacheable =
          response &&
          response.status === 200 &&
          response.type === "basic" &&
          url.origin === self.location.origin;

        if (cacheable) {
          const copy = response.clone();

          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
        }

        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);

        if (cached) {
          return cached;
        }

        /*
         * Last resort: a real Response, so the handler always satisfies
         * the spec. 503 rather than 200 so the page can tell this apart
         * from a genuine offline-capable response.
         */
        return new Response("Offline", {
          status: 503,
          statusText: "Offline",
          headers: { "Content-Type": "text/plain" },
        });
      }),
  );
});
