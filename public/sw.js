const CACHE_NAME = "indocia-pwa-v1";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      let payload = {};

      try {
        payload = event.data ? event.data.json() : {};
      } catch {
        payload = { body: event.data?.text() || "" };
      }

      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      // Open pages reload the feed this push belongs to.
      const forCustomer = Boolean(payload.customerNotification);
      windows.forEach((client) =>
        client.postMessage({ type: "indocia:push", forCustomer }),
      );

      const pageIsVisible = windows.some(
        (client) => client.visibilityState === "visible",
      );

      if (
        pageIsVisible &&
        !payload.customerNotification &&
        !payload.testNotification
      ) {
        return;
      }

      const link =
        typeof payload.link === "string" && payload.link.startsWith("/")
          ? payload.link
          : payload.customerNotification
            ? "/"
            : "/business";

      await self.registration.showNotification(
        String(
          payload.title ||
            (payload.customerNotification
              ? "Order update"
              : "New business notification"),
        ).slice(0, 160),
        {
          body: String(payload.body || "").slice(0, 420),
          icon: "/indocia_logo.webp",
          badge: "/favicon.webp",
          tag: String(payload.tag || "indocia-notification"),
          silent: pageIsVisible && !payload.testNotification,
          renotify: true,
          /*
           * A web notification cannot carry its own sound: the phone plays
           * its notification sound for this app. Vibration and a notification
           * that stays until it is dealt with are what a web page can add, so
           * a new business order is still noticed when the sound is muted.
           */
          vibrate: [250, 100, 250, 100, 250],
          requireInteraction: !payload.customerNotification,
          data: { link },
        },
      );
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  event.waitUntil(
    (async () => {
      const target = new URL(
        event.notification.data?.link || "/business",
        self.location.origin,
      );
      if (target.origin !== self.location.origin) return;

      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const existing = windows.find(
        (client) => new URL(client.url).origin === self.location.origin,
      );

      if (existing) {
        await existing.navigate(target.href);
        await existing.focus();
        return;
      }

      await self.clients.openWindow(target.href);
    })(),
  );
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
