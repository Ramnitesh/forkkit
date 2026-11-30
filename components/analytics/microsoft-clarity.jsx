"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

const SCRIPT_ID = "microsoft-clarity-business-website";
const BOOTSTRAP_ID = "microsoft-clarity-bootstrap";

/*
 * Clarity is global for this deployment. Partner and admin (platform) areas
 * are the only routes that must never be recorded; everything else — public
 * site, business dashboard, storefront, checkout and login/signup — is tracked.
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

function tenantFromLocation(pathname) {
  try {
    const host = window.location.hostname.toLowerCase();

    if (
      host &&
      host !== "indocia.in" &&
      host !== "www.indocia.in" &&
      host.endsWith(".indocia.in")
    ) {
      return host.split(".")[0];
    }
  } catch {
    /* fall through to the path form */
  }

  const match = typeof pathname === "string" && pathname.match(/^\/t\/([^/]+)/);

  return match ? decodeURIComponent(match[1]) : null;
}

function areaFromPathname(pathname) {
  if (!pathname) return null;

  if (pathname.includes("/login") || pathname.includes("/signup")) {
    return "auth";
  }

  if (pathname === "/t" || pathname.startsWith("/t/")) {
    return "storefront";
  }

  if (pathname === "/business" || pathname.startsWith("/business/")) {
    return "business";
  }

  if (pathname === "/partner" || pathname.startsWith("/partner/")) {
    return "partner";
  }

  if (pathname === "/platform" || pathname.startsWith("/platform/")) {
    return "platform";
  }

  return "marketing";
}

function applyTags(clarity, pathname) {
  if (typeof clarity !== "function") return;

  const area = areaFromPathname(pathname);

  if (area) clarity("setTag", "area", area);

  const tenant = tenantFromLocation(pathname);

  if (tenant) clarity("setTag", "tenant", tenant);
}

export default function MicrosoftClarity() {
  const pathname = usePathname();
  const projectId = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID;
  const pathnameRef = useRef(pathname);
  const [shouldLoad, setShouldLoad] = useState(false);

  // Keep the latest route available to async script callbacks.
  pathnameRef.current = pathname;

  const excluded = isExcludedRoute(pathname);
  const routeKnown = Boolean(pathname);

  /*
   * Once a script has been requested, keep it mounted even if the user moves
   * to an excluded route before the async tag finishes loading. Stopping is
   * handled through the Clarity API, not by removing the script.
   */
  const shouldRenderScript = Boolean(projectId) && routeKnown && (shouldLoad || !excluded);

  useEffect(() => {
    if (projectId && routeKnown && !excluded) setShouldLoad(true);
  }, [projectId, routeKnown, excluded]);

  useEffect(() => {
    if (!projectId) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(
          "[MicrosoftClarity] NEXT_PUBLIC_CLARITY_PROJECT_ID is not set; " +
            "Clarity is disabled. Set it before `next build`.",
        );
      }

      return;
    }

    if (!pathname) return;

    /*
     * window.clarity is defined by the bootstrap script below as soon as the
     * tag is rendered, so calls made before the remote tag finishes loading
     * are queued and replayed by Clarity.
     */
    const clarity = window.clarity;

    if (typeof clarity !== "function") return;

    applyTags(clarity, pathname);

    if (isExcludedRoute(pathname)) {
      clarity("stop");
    } else {
      clarity("resume");
    }
  }, [pathname, projectId]);

  const handleLoad = useCallback(() => {
    const clarity = window.clarity;
    const currentPath = pathnameRef.current;

    if (typeof clarity !== "function") return;

    applyTags(clarity, currentPath);

    // The route may have changed while the async tag was still loading.
    if (isExcludedRoute(currentPath)) {
      clarity("stop");
    }
  }, []);

  if (!shouldRenderScript) return null;

  const bootstrap = `window.clarity=window.clarity||function(){(window.clarity.q=window.clarity.q||[]).push(arguments)};`;

  return (
    <>
      <Script id={BOOTSTRAP_ID} strategy="afterInteractive">
        {bootstrap}
      </Script>
      <Script
        id={SCRIPT_ID}
        strategy="afterInteractive"
        src={`https://www.clarity.ms/tag/${encodeURIComponent(projectId)}`}
        onLoad={handleLoad}
      />
    </>
  );
}
