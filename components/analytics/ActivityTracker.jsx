"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/* =========================================================
   ActivityTracker

   Invisible client component mounted once in the business
   dashboard layout. Reports one authenticated `page_view` per
   business page the tenant opens, so the platform admin can see
   what each tenant is actually exploring. Fires only when a
   token exists (signed-in), never on the login page, and is
   best-effort on the server - it can't disturb the dashboard.
========================================================= */

const SKIP_PATHS = ["/business/login"];

export default function ActivityTracker() {
  const pathname = usePathname();

  const lastBeat = useRef(null);

  useEffect(() => {
    if (!pathname) return;

    if (SKIP_PATHS.includes(pathname)) return;

    let token = null;

    try {
      token = window.localStorage.getItem("indocia-token");
    } catch {
      token = null;
    }

    if (!token) return;

    /*
     * Same dedupe window as the public tracker - counts real
     * navigation between pages, swallows StrictMode double-fires.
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
        fetch("/api/business/track", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            eventType: "page_view",
            pagePath: pathname,
          }),
          keepalive: true,
        }).catch(() => {});
      } catch {
        /* Tracking is additive - never let it disturb the page. */
      }
    };

    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      window.requestIdleCallback(beat, { timeout: 2000 });
    } else {
      const timer = setTimeout(beat, 0);

      return () => clearTimeout(timer);
    }
  }, [pathname]);

  return null;
}