"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const ROUTE_KEY = "indocia-last-app-route";
const APP_PREFIXES = ["/business", "/partner", "/platform"];

function isAppRoute(pathname) {
  return APP_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function Providers({ children }) {
  const pathname = usePathname();

  useEffect(() => {
    if (!isAppRoute(pathname)) return;

    window.localStorage.setItem(
      ROUTE_KEY,
      `${window.location.pathname}${window.location.search}${window.location.hash}`,
    );
  }, [pathname]);

  return children;
}
