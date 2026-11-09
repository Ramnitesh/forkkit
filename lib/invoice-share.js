/**
 * Public, shareable URL for an invoice.
 *
 * Kept in its own module (rather than alongside the invoice helpers in
 * lib/invoices.js) because it is a pure function used by both the server
 * routes and the browser. Importing it from lib/invoices.js on the client
 * would pull the database layer into the client bundle.
 *
 * The invoice id in the path is all the public route needs, so the link
 * opens for anybody - a customer with no account, as well as the same link
 * you would send on WhatsApp. The `key` query string is kept because older
 * shared links contain it; the route no longer requires it.
 */
export function buildInvoiceShareUrl(tenantSlug, invoiceId) {
  if (!tenantSlug || !invoiceId) return null;

  return `/t/${tenantSlug}/invoice/${invoiceId}?key=${invoiceId.slice(0, 8)}`;
}
