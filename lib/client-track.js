"use client";

/* =========================================================
   client-track - fire-and-forget business activity events
   from dashboard UI (plan chooser opens, feature manage opens).
   Best-effort: failures are swallowed, never surfaced.
========================================================= */

export function trackBusinessEvent(eventType, pagePath, detail) {
  try {
    const token = window.localStorage.getItem("indocia-token");

    if (!token) return;

    fetch("/api/business/track", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ eventType, pagePath, detail }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* Tracking is additive. */
  }
}
