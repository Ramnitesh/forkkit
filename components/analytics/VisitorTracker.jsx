"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const STORAGE_KEY = "indocia-visitor-id";

/* =========================================================
   VisitorTracker

   Invisible client component that reports one anonymous
   `page_view` per route the visitor opens. Mount it once in a
   layout (storefront, marketing) and it follows pathname
   changes on its own.

   Identity: a random UUID generated on first visit and kept in
   localStorage. It is never linked to an account, email or phone
   — "unique visitors" is an honest approximation per browser,
   which is all the platform admin needs to see traffic trends.
========================================================= */

function getVisitorId() {
  try {
    let id = window.localStorage.getItem(STORAGE_KEY);

    if (!id) {
      id = crypto.randomUUID();

      window.localStorage.setItem(STORAGE_KEY, id);
    }

    return id;
  } catch {
    /* localStorage can be unavailable (private mode, sandboxed
       iframes). A fresh id per page view still keeps the beacon
       working, just with less merging across pages. */
    try {
      return crypto.randomUUID();
    } catch {
      return `v-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
  }
}

export default function VisitorTracker({ scope = "site", slug = null }) {
  const pathname = usePathname();

  const lastBeat = useRef(null);

  useEffect(() => {
    if (!pathname) return;

    /*
     * Count every real view — including revisits to the same page —
     * but swallow the duplicate fires React StrictMode causes on
     * mount (two effects on the same path within a tick). The
     * 3-second window is a safe distance between the two.
     */
    const now = Date.now();

    if (
      lastBeat.current &&
      lastBeat.current.path === pathname &&
      now - lastBeat.current.at < 3000
    ) {
      return;
    }

    const beat = () => {
      lastBeat.current = { path: pathname, at: Date.now() };

      try {
        const payload = {
          eventType: "page_view",
          visitorId: getVisitorId(),
          pagePath: pathname,
          pageTitle: typeof document !== "undefined" ? document.title : "",
          timezone:
            typeof Intl !== "undefined" &&
            typeof Intl.DateTimeFormat === "function"
              ? Intl.DateTimeFormat().resolvedOptions().timeZone || ""
              : "",
        };

        if (scope === "store" && slug) {
          payload.tenantSlug = slug;
        }

        fetch("/api/track", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          keepalive: true,
        }).catch(() => {});
      } catch {
        /* Tracking is additive — never let it disturb the page. */
      }
    };

    /*
     * Defer past first paint so the beacon never competes with the
     * route's own rendering. requestIdleCallback when available,
     * otherwise a short timeout.
     */
    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      window.requestIdleCallback(beat, { timeout: 2000 });
    } else {
      const timer = setTimeout(beat, 0);

      return () => clearTimeout(timer);
    }
  }, [pathname, scope, slug]);

  return null;
}