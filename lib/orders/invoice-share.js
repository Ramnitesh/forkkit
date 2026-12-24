import { getTenantOrigin } from "@/lib/business/navigation";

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
/**
 * The value used in an invoice link. Numbers like INV/26-27/0001 contain
 * slashes, which turn into %2F in a path and are rejected by some hosts and
 * proxies, so only slash-free numbers are used; everything else uses the id.
 */
export function invoiceLinkToken(invoiceId, invoiceNumber) {
  if (invoiceNumber && /^[A-Za-z0-9-]+$/.test(invoiceNumber)) return invoiceNumber;
  return invoiceId || "";
}

export function buildInvoiceShareUrl(tenantSlug, invoiceId, invoiceNumber) {
  if (!tenantSlug) return null;

  const token = invoiceLinkToken(invoiceId, invoiceNumber);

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

/**
 * The full link to send to a customer: the business's own slug domain
 * (https://<slug>.indocia.in/invoice/<number>), whichever address the POS
 * is open on. On localhost and preview hosts the link stays on that host so
 * it can still be tried out.
 */
export function absoluteInvoiceUrl(invoicePath, tenantSlug) {
  if (!invoicePath || typeof window === "undefined") return invoicePath || "";

  const host = window.location.hostname;
  const onProduction = host === "indocia.in" || host.endsWith(".indocia.in");

  if (!tenantSlug || !onProduction) return new URL(invoicePath, window.location.origin).href;

  const rest = invoicePath.replace(`/t/${tenantSlug}`, "") || "/";

  return getTenantOrigin(tenantSlug, rest);
}
