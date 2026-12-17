"use client";

import Script from "next/script";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { areaFromPathname, tenantFromLocation } from "./route-context";

const BOOTSTRAP_ID = "google-analytics-bootstrap";
const SCRIPT_ID = "google-analytics-gtag";

/*
 * Same scope as Microsoft Clarity: everything is measured except the partner
 * and admin (platform) areas. GA4's enhanced measurement already reports
 * client-side route changes (history events), so no manual page_view is sent.
 */
function isExcludedRoute(pathname) {
  if (!pathname) return false;

  return (
    pathname === "/platform" ||
    pathname.startsWith("/platform/") ||
    pathname === "/partner" ||
    pathname.startsWith("/partner/")
  );
}

export default function GoogleAnalytics() {
  const pathname = usePathname();
  const measurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  const excluded = isExcludedRoute(pathname);

  // GA's documented opt-out switch: stops all hits for this property.
  useEffect(() => {
    if (!measurementId || !pathname) return;

    window[`ga-disable-${measurementId}`] = excluded;

    // `set` applies to every later event; undefined clears a stale tenant.
    if (typeof window.gtag === "function") {
      window.gtag("set", {
        area: areaFromPathname(pathname),
        tenant: tenantFromLocation(pathname) || undefined,
      });
    }
  }, [measurementId, pathname, excluded]);

  if (!measurementId || !pathname) return null;

  const id = encodeURIComponent(measurementId);
  // Initial hit: tag area/tenant up front so the first page_view carries them.
  const context = JSON.stringify({
    area: areaFromPathname(pathname),
    tenant: tenantFromLocation(pathname) || undefined,
  });
  const bootstrap =
    `window.dataLayer=window.dataLayer||[];` +
    `function gtag(){dataLayer.push(arguments)}` +
    `window.gtag=gtag;` +
    `window['ga-disable-${id}']=${excluded};` +
    `gtag('js',new Date());gtag('set',${context});gtag('config','${id}');`;

  return (
    <>
      <Script id={SCRIPT_ID} strategy="afterInteractive" src={`https://www.googletagmanager.com/gtag/js?id=${id}`} />
      <Script id={BOOTSTRAP_ID} strategy="afterInteractive">
        {bootstrap}
      </Script>
    </>
  );
}
