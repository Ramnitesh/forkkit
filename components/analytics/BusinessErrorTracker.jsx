"use client";

import { useEffect } from "react";

import { trackBusinessEvent } from "@/lib/core/client-track";

/*
 * Captures unexpected client-side dashboard failures as a health signal for
 * the platform team. It deliberately records only a short, sanitised message
 * and route -- never form values, tokens, stack traces, or customer data.
 */
export default function BusinessErrorTracker() {
  useEffect(() => {
    const sent = new Set();

    const report = (value) => {
      const message = String(value || "Unexpected dashboard error")
        .replace(/https?:\/\/\S+/g, "[url]")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 180);
      const pagePath = window.location.pathname;
      const fingerprint = `${pagePath}:${message}`;

      if (!message || sent.has(fingerprint)) return;
      sent.add(fingerprint);
      trackBusinessEvent("dashboard_error", pagePath, { message });
    };

    const onError = (event) => report(event.message);
    const onRejection = (event) => report(event.reason?.message || event.reason);

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);

    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
