/**
 * Public, shareable URL for an invoice.
 *
 * Kept in its own module (rather than alongside the invoice helpers in
 * lib/invoices.js) because it is a pure function used by both the server
 * routes and the browser. Importing it from lib/invoices.js on the client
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
