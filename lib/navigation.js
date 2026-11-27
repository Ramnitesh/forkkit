import { currentAppPath, withInvoiceReturnTo } from "@/lib/invoice-share";

const ROOT_DOMAIN = "indocia.in";

export { ROOT_DOMAIN };

export function openAppRoute(href) {
  if (typeof window === "undefined" || !href) return;
  window.location.assign(withInvoiceReturnTo(href, currentAppPath()));
}

export function goBackInApp(fallback = "/business") {
  if (typeof window === "undefined") return;

  if (window.history.length > 1) {
    window.history.back();
    return;
  }

  window.location.assign(fallback);
}

/**
 * The canonical public origin for a store: `https://<slug>.indocia.in`.
 *
 * Use this when building a URL that leaves the app - a shared coupon link,
 * a WhatsApp message, anything a customer will open in their own browser.
 * `getTenantUrl` is for in-app navigation and returns a *relative* path when
 * it detects it is already on a tenant subdomain, so it must not be used for
 * share links: it would hand someone a `/t/<slug>` path with no host, which
 * only resolves on the main domain.
 */
export function getTenantOrigin(tenantSlug, path = "/") {
  if (!tenantSlug) return path;

  const normalizedPath = path === "/" ? "" : path.startsWith("/") ? path : `/${path}`;

  return `https://${tenantSlug}.${ROOT_DOMAIN}${normalizedPath}`;
}

/**
 * Google Maps search link for a storefront address. Returns an empty string
 * when there is no address so callers can avoid rendering a dead link.
 */
export function getGoogleMapsUrl(address) {
  const query = String(address || "").trim();

  return query
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
    : "";
}

export function getTenantUrl(tenantSlug, path = "/") {
  // Normalize path
  const normalizedPath =
    path === "/" ? "" : path.startsWith("/") ? path : `/${path}`;
  if (typeof window === "undefined") {
    // Server-side fallback
    return `/t/${tenantSlug}${normalizedPath}`;
  }
  const hostname = window.location.hostname;
  // Main Indocia domain
  if (hostname === ROOT_DOMAIN || hostname === `www.${ROOT_DOMAIN}`) {
    return `https://${tenantSlug}.${ROOT_DOMAIN}${normalizedPath}`;
  }
  // Indocia tenant subdomain
  if (hostname.endsWith(`.${ROOT_DOMAIN}`)) {
    return normalizedPath || "/";
  }

  // Fallback
  return `/t/${tenantSlug}${normalizedPath}`;
}
