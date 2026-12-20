"use client";

import { useEffect, useRef } from "react";

import { usePathname } from "next/navigation";

import {
  getStoredCustomer,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";
import { createId } from "@/lib/core/id";

/**
 * Sends a best-effort page-view beacon to /api/public/track.
 *
 * Mounted once in the tenant layout. It reports the *public* path
 * (`window.location.pathname`, with the internal `/t/<slug>` prefix
 * stripped) rather than Next's `usePathname()`, which on a subdomain is
 * the rewritten `/t/<slug>` route and would make every "top page" read
 * like an internal path.
 *
 * When the visitor is logged in the stored customer token rides along in
 * the Authorization header so the server can tie the visit to a real
 * customer; anonymous visits are still counted by the cookie the track
 * route mints on first sight.
 *
 * Honours Do-Not-Track, throttles repeat views of one path, and renders
 * nothing.
 */

const THROTTLE_MS = 30000;

const SESSION_KEY = "indocia-visit-session";

function getSessionId() {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);

    if (!id) {
      id = createId();

      sessionStorage.setItem(SESSION_KEY, id);
    }

    return id;
  } catch {
    return null;
  }
}

function publicPath(slug) {
  try {
    let path = window.location.pathname || "/";

    const prefix = `/t/${encodeURIComponent(slug)}`;

    if (path === prefix) {
      path = "/";
    } else if (path.startsWith(`${prefix}/`)) {
      path = path.slice(prefix.length);
    }

    return path || "/";
  } catch {
    return "/";
  }
}

export default function StorefrontVisitTracker({ slug }) {
  const pathname = usePathname();

  const lastRef = useRef({ path: null, at: 0 });

  useEffect(() => {
    if (!slug) return;

    /* The dashboard's theme preview is not a real visit. */
    if (new URLSearchParams(window.location.search).has("themePreview")) return;

    if (typeof navigator !== "undefined" && navigator.doNotTrack === "1") {
      return;
    }

    const path = publicPath(slug);

    const now = Date.now();

    if (
      lastRef.current.path === path &&
      now - lastRef.current.at < THROTTLE_MS
    ) {
      return;
    }

    lastRef.current = { path, at: now };

    const session = getStoredCustomer(slug);

    const headers = { "Content-Type": "application/json" };

    Object.assign(headers, customerAuthHeaders(slug, session?.token));

    const body = JSON.stringify({
      slug,
      path,
      referrer: typeof document !== "undefined" ? document.referrer || "" : "",
      sessionId: getSessionId(),
    });

    const send = () => {
      try {
        /* sendBeacon cannot carry the auth header, so logged-in views use
           fetch; anonymous views use the cheaper beacon. */
        if (!session?.token && navigator.sendBeacon) {
          navigator.sendBeacon(
            "/api/public/track",
            new Blob([body], { type: "application/json" }),
          );

          return;
        }

        fetch("/api/public/track", {
          method: "POST",
          headers,
          body,
          keepalive: true,
          cache: "no-store",
        }).catch(() => {});
      } catch {
        /* ignore - analytics must never surface to the visitor */
      }
    };

    send();
  }, [slug, pathname]);

  return null;
}
