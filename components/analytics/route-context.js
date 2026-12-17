/*
 * Route context shared by the analytics tags (Microsoft Clarity, Google
 * Analytics): which area of the app a path belongs to, and which tenant
 * storefront (subdomain or /t/<slug>) it is on.
 */

export function tenantFromLocation(pathname) {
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

export function areaFromPathname(pathname) {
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
