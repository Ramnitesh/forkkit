import { currentAppPath, withInvoiceReturnTo } from "@/lib/orders/invoice-share";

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

const PAGE_LAYERS = new Map();
const LAYER_KEY = "__indociaBackLayer";
let popListenerAttached = false;

function pageLayers() {
  const key = window.location.pathname;

  if (!PAGE_LAYERS.has(key)) PAGE_LAYERS.set(key, []);

  return PAGE_LAYERS.get(key);
}

function runLayerHandler(handler) {
  try {
    if (typeof document.startViewTransition === "function") {
      document.startViewTransition(() => handler());
      return;
    }
  } catch {}

  handler();
}

function attachPopListener() {
  if (popListenerAttached || typeof window === "undefined") return;

  popListenerAttached = true;

  window.addEventListener("popstate", (event) => {
    const layers = pageLayers();
    if (!layers.length) return;

    const layerKey = event.state?.[LAYER_KEY];
    const index = layerKey
      ? layers.findIndex((layer) => layer.key === layerKey)
      : layers.length - 1;

    if (index < 0) return;

    const [layer] = layers.splice(index, 1);
    runLayerHandler(layer.handler);
  });
}

export function pushBackLayer(handler, key = "layer") {
  if (typeof window === "undefined" || typeof handler !== "function") return;

  attachPopListener();

  const layers = pageLayers();
  const existing = layers.find((layer) => layer.key === key);

  if (existing) {
    existing.handler = handler;
    return key;
  }

  layers.push({ key, handler });
  window.history.pushState(
    { ...(window.history.state || {}), [LAYER_KEY]: key },
    "",
  );

  return key;
}

export function replaceTopBackLayer(handler, key) {
  if (typeof window === "undefined" || typeof handler !== "function") return;

  const layers = pageLayers();

  if (layers.length) {
    layers[layers.length - 1].handler = handler;
    if (key) layers[layers.length - 1].key = key;
    return;
  }

  pushBackLayer(handler, key);
}

export function clearBackLayers(pathname) {
  if (pathname) {
    PAGE_LAYERS.delete(pathname);
    return;
  }

  PAGE_LAYERS.clear();
}

export function goBackWithinPage(fallbackHandler, fallbackRoute) {
  if (typeof window === "undefined") return;

  if (pageLayers().length) {
    window.history.back();
    return;
  }

  if (typeof fallbackHandler === "function") {
    fallbackHandler();
    return;
  }

  goBackInApp(fallbackRoute);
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

  const normalizedPath =
    path === "/" ? "" : path.startsWith("/") ? path : `/${path}`;

  return `https://${tenantSlug}.${ROOT_DOMAIN}${normalizedPath}`;
}

/**
 * Google Maps search link for a storefront address. Returns an empty string
 * when there is no address so callers can avoid rendering a dead link.
 */
export function getGoogleMapsUrl(name, address) {
  const query = [name, address]
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .join(", ");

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
