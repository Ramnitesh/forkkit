import { buildInvoicePdf } from "./invoice-pdf";
import { loadPdfImage } from "./pdf-image";
import { registerIndic } from "./pdf-writer";
import { sellerWithDesign } from "@/lib/orders/invoice-design";
import { loadInvoicePaymentSafe } from "@/lib/orders/invoice-receivables";
import { normalizeOrderItems } from "@/lib/orders/order-items";

/** "INV/26-27/0001" -> "INV-26-27-0001.pdf", safe in a Content-Disposition header. */
export function invoicePdfFilename(invoice = {}) {
  const base = String(invoice.number || invoice.id || "invoice")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `${base || "invoice"}.pdf`;
}

const DEVANAGARI = /[ऀ-ॿ]/;

/**
 * Load the Devanagari shaper (fontkit + a 270 KB font) only for a document that
 * has Devanagari text; every other invoice never touches it.
 */
/* Loaded here, not at the top, so building a PDF never needs a database connection. */
async function paymentOf(invoice) {
  const { getDb } = await import("@/lib/core/mongodb");

  return loadInvoicePaymentSafe(getDb(), invoice.tenantId, invoice);
}

async function enableIndicFor(...parts) {
  if (!DEVANAGARI.test(JSON.stringify(parts))) return;

  registerIndic(await import("./pdf-indic"));
}

/**
 * The invoice as PDF bytes.
 *
 * `images` can carry already loaded { logo, signature, stamp } (a batch loads
 * each once). `withPayment` adds the balance still due and the due date to the
 * page; a batch export turns it off to save a query per invoice.
 */
export async function invoicePdfBytes(invoice, tenant, { images = null, withPayment = true } = {}) {
  /* Logo, colour, bank and UPI come from the current settings, not the snapshot. */
  const seller = tenant?.taxSettings === undefined ? invoice.seller || {} : sellerWithDesign(invoice.seller, tenant.taxSettings, tenant.paymentSettings);

  const [logo, signature, stamp, payment] = await Promise.all([
    images ? images.logo : loadPdfImage(seller.logoUrl, invoice.tenantId),
    images ? images.signature : loadPdfImage(seller.signatureUrl, invoice.tenantId),
    images ? images.stamp : loadPdfImage(seller.stampUrl, invoice.tenantId),
    withPayment ? paymentOf(invoice) : null,
  ]);

  await enableIndicFor(invoice, tenant);

  return buildInvoicePdf({
    invoice: { ...invoice, seller, items: normalizeOrderItems(invoice.items), ...(payment ? { payment } : {}) },
    tenant: tenant || {},
    images: { logo, signature, stamp },
  });
}

/** A Response carrying the invoice as an A4 PDF download. */
export async function invoicePdfResponse(invoice, tenant, options = {}) {
  const bytes = await invoicePdfBytes(invoice, tenant, options);

  return new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${invoicePdfFilename(invoice)}"`,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, no-store",
    },
  });
}
