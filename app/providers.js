"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import brandTheme from "@/lib/storefront/brand-theme";
import { clearBackLayers } from "@/lib/business/navigation";
import "@/lib/business/install-prompt";

const ROUTE_KEY = "indocia-last-app-route";
const APP_PREFIXES = ["/business", "/partner", "/platform"];

function isAppRoute(pathname) {
  return APP_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function isMarketingRoute(pathname) {
  return !isAppRoute(pathname) && !pathname.startsWith("/t/");
}

function syncSystemChrome(pathname) {
  const site = isMarketingRoute(pathname);
  const color = site
    ? brandTheme.siteHeaderBackground
    : brandTheme.headerBackground;

  const mainMeta = document.head.querySelector('meta[name="theme-color"]:not([media])');

  if (mainMeta) mainMeta.setAttribute("content", color);

  ["light", "dark"].forEach((scheme) => {
    const selector = `meta[name="theme-color"][media="(prefers-color-scheme: ${scheme})"]`;
    let meta = document.head.querySelector(selector);

    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      meta.media = `(prefers-color-scheme: ${scheme})`;
      document.head.appendChild(meta);
    }

    meta.setAttribute("content", color);
  });

  const manifest = document.head.querySelector('link[rel="manifest"]');

  if (manifest) {
    manifest.setAttribute(
      "href",
      site ? "/manifest.webmanifest?variant=site" : "/manifest.webmanifest",
    );
  }
}

export function Providers({ children }) {
  const pathname = usePathname();
  const previousPathname = useRef(pathname);

  useEffect(() => {
    if (previousPathname.current !== pathname) {
      clearBackLayers(previousPathname.current);
      previousPathname.current = pathname;
    }
  }, [pathname]);

  useEffect(() => {
    if (!isAppRoute(pathname)) return;

    window.localStorage.setItem(
      ROUTE_KEY,
      `${window.location.pathname}${window.location.search}${window.location.hash}`,
    );
  }, [pathname]);

  useEffect(() => {
    syncSystemChrome(pathname);
  }, [pathname]);

  return children;
}
