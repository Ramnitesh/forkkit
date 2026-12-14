"use client";

import { useEffect, useState } from "react";

/* Partner referral: keep the code for the signup and name who referred. */
export function useReferral(referralCode) {
  const [referralName, setReferralName] = useState(null);

  /*
   * Persist the referral code for the whole signup session and confirm it
   * resolves to an active partner so the page can say who referred them.
   * Failing silently is the point: an invalid code must not block signup.
   *
   * The cookie carries `CODE~issuedAt` so the server can enforce the
   * attribution window. Re-visiting with the same code keeps the original
   * click time instead of resetting the clock on every page load.
   */
  useEffect(() => {
    if (!referralCode) return undefined;

    const DAY_SECONDS = 60 * 60 * 24;

    const existing = document.cookie
      .split("; ")
      .find((part) => part.startsWith("indocia-ref="));

    const existingValue = existing ? existing.slice("indocia-ref=".length) : "";

    const [existingCode, existingStamp] = existingValue.split("~");

    const issuedAt =
      String(existingCode || "").toUpperCase() === referralCode &&
      Number(existingStamp) > 0
        ? Number(existingStamp)
        : Date.now();

    const writeCookie = (days) => {
      document.cookie = `indocia-ref=${referralCode}~${issuedAt}; path=/; max-age=${
        days * DAY_SECONDS
      }; samesite=lax`;
    };

    writeCookie(30);

    let cancelled = false;

    fetch(`/api/partner/referral?code=${encodeURIComponent(referralCode)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;

        if (data?.valid) {
          setReferralName(data.referrerName || "a partner");
        }

        const windowDays = Number(data?.attributionWindowDays);

        /* Honour a window longer than the 30-day default; a shorter
         * window is enforced server-side at bind time anyway. */
        if (Number.isFinite(windowDays) && windowDays > 30) {
          writeCookie(windowDays);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [referralCode]);

  return referralName;
}
