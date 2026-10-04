"use client";

import { useEffect } from "react";

/**
 * Captures a `?ref=CODE` referral parameter into localStorage.
 *
 * Mounted in the tenant layout so a shared link works wherever it lands — the
 * customer might browse the menu for a minute before logging in, and the code
 * has to survive that. The store the customer belongs to comes in as a prop
 * rather than being parsed out of `window.location.pathname`: on the canonical
 * tenant subdomain the pathname is just "/", so a regex match there finds
 * nothing and every shared link would be silently dropped.
 *
 * Storing unconditionally is safe — the Referrals tab only renders when the
 * store runs a program, and the server refuses to bind a code for a store that
 * does not.
 *
 * Renders nothing.
 */
export default function ReferralCapture({ slug }) {
  useEffect(() => {
    if (!slug) return;

    try {
      const code = new URLSearchParams(window.location.search).get("ref");

      if (!code) return;

      /* Same normalisation as normalizeCodeInput in lib/referral-rules.js —
         the server re-normalises anyway, this just avoids storing junk. */
      const clean = code
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 32);

      if (!clean) return;

      localStorage.setItem(`indocia-referral-${slug}`, clean);
    } catch {
      /* private mode / storage disabled — the code is simply not captured */
    }
  }, [slug]);

  return null;
}
