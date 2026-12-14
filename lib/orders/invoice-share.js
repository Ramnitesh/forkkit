/**
 * Public, shareable URL for an invoice.
 *
 * Kept in its own module (rather than alongside the invoice helpers in
 * lib/orders/invoices.js) because it is a pure function used by both the server
 * routes and the browser. Importing it from lib/orders/invoices.js on the client
 * would pull the database layer into the client bundle.
 *
 * The invoice number is unique per tenant, so it makes a short link that is
 * still easy to recognize on a receipt. Older UUID links keep working: the
 * public route resolves either value, and ignores the legacy `key` query.
 */
export function buildInvoiceShareUrl(tenantSlug, invoiceId, invoiceNumber) {
  if (!tenantSlug) return null;

  const token = invoiceNumber || invoiceId;

  if (!token) return null;

  return `/t/${tenantSlug}/invoice/${encodeURIComponent(token)}`;
}

export function currentAppPath() {
  if (typeof window === "undefined") return "";
  return `${window.location.pathname}${window.location.search}${window.location.hash}`;
}

export function withInvoiceReturnTo(href, returnTo = currentAppPath()) {
  if (!href || !returnTo) return href;

  const separator = href.includes("?") ? "&" : "?";
  return `${href}${separator}returnTo=${encodeURIComponent(returnTo)}`;
}

export const withReturnTo = withInvoiceReturnTo;

export function safeInvoiceReturnTo(value) {
  if (!value || typeof window === "undefined") return null;

  try {
    const url = new URL(value, window.location.origin);

    if (url.origin !== window.location.origin) return null;

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
