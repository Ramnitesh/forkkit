/**
 * Public, shareable URL for an invoice.
 *
 * Kept in its own module (rather than alongside the invoice helpers in
 * lib/invoices.js) because it is a pure function used by both the server
 * routes and the browser. Importing it from lib/invoices.js on the client
 * would pull the database layer into the client bundle.
 *
 * The `key` is the first 8 characters of the invoice id, and is what the
 * public route validates — so the link opens for a customer who has no
 * account, which is the point: this is the same link you would send on
 * WhatsApp.
 */
export function buildInvoiceShareUrl(tenantSlug, invoiceId) {
  if (!tenantSlug || !invoiceId) return null;

  return `/t/${tenantSlug}/invoice/${invoiceId}?key=${invoiceId.slice(0, 8)}`;
}
