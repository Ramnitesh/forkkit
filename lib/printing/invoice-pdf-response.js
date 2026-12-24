import { buildInvoicePdf } from "./invoice-pdf";
import { loadPdfImage } from "./pdf-image";
import { registerIndic } from "./pdf-writer";
import { normalizeOrderItems } from "@/lib/orders/order-items";

/** "INV/26-27/0001" -> "INV-26-27-0001.pdf", safe in a Content-Disposition header. */
export function invoicePdfFilename(invoice = {}) {
  const base = String(invoice.number || invoice.id || "invoice")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `${base || "invoice"}.pdf`;
}

const DEVANAGARI = /[\u0900-\u097f]/;

/**
 * Load the Devanagari shaper (fontkit + a 270 KB font) only for a document that
 * has Devanagari text; every other invoice never touches it.
 */
async function enableIndicFor(...parts) {
  if (!DEVANAGARI.test(JSON.stringify(parts))) return;

  registerIndic(await import("./pdf-indic"));
}

/** A Response carrying the invoice as an A4 PDF download. */
export async function invoicePdfResponse(invoice, tenant) {
  const [signature, stamp] = await Promise.all([
    loadPdfImage(invoice.seller?.signatureUrl, invoice.tenantId),
    loadPdfImage(invoice.seller?.stampUrl, invoice.tenantId),
  ]);

  await enableIndicFor(invoice, tenant);

  const bytes = buildInvoicePdf({
    invoice: { ...invoice, items: normalizeOrderItems(invoice.items) },
    tenant: tenant || {},
    images: { signature, stamp },
  });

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
