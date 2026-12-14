"use client";

import { useEffect } from "react";

/* Shown when a page throws. Plain styles: it must work when the app's do not. */
export function CrashScreen({ error, reset }) {
  useEffect(() => {
    console.error(error);
    fetch("/api/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: String(error?.message || "Unknown error"),
        stack: String(error?.stack || ""),
        path: window.location.pathname,
      }),
      keepalive: true,
    }).catch(() => {});
  }, [error]);

  return (
    <div style={{ padding: "3rem 1.5rem", textAlign: "center", fontFamily: "system-ui" }}>
      <h2 style={{ fontSize: "1.25rem", fontWeight: 700 }}>Something went wrong</h2>
      <p style={{ marginTop: "0.5rem", opacity: 0.7 }}>
        This page could not be shown. Please try again.
      </p>
      <button
        type="button"
        onClick={() => reset()}
        style={{
          marginTop: "1.25rem",
          padding: "0.6rem 1.25rem",
          borderRadius: "0.5rem",
          border: "1px solid currentColor",
          cursor: "pointer",
        }}
      >
        Try again
      </button>
    </div>
  );
}
