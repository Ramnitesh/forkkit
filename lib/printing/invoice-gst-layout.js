/*
 * The GST parts of an invoice as plain data, shared by the thermal (ESC/POS)
 * and the browser print layouts so they never disagree: what the document is
 * called, the seller and buyer identity lines, the tax rows and the rate-wise
 * table. Pure: no formatting beyond what the numbers need.
 */

import { DOC_TYPE_LABELS, isLegacyTaxedInvoice } from "../orders/gst/doc-type.js";
import { amountInWords } from "../orders/gst/amount-in-words.js";
import { stateName } from "../orders/gst/state-codes.js";

const money = (value) => Math.round((Number(value) || 0) * 100) / 100;

/** "Tax Invoice" etc. Rows from before document types: Tax Invoice if tax was charged, else Receipt. */
export function invoiceTitle(invoice = {}) {
  if (isLegacyTaxedInvoice(invoice)) return DOC_TYPE_LABELS.tax_invoice;

  return DOC_TYPE_LABELS[invoice.docType] || DOC_TYPE_LABELS.receipt;
}

/** A bill printed before the sale is completed: only what the counter chose, else just "Bill". */
export function draftBillTitle(order = {}) {
  return DOC_TYPE_LABELS[order.docTypeOverride] || "Bill";
}

export function sellerIdentityLines(invoice = {}) {
  const seller = invoice.seller;

  if (!seller) return [];

  return [
    seller.gstin && `GSTIN: ${seller.gstin}`,
    seller.pan && `PAN: ${seller.pan}`,
    ...(seller.licences || []).map((licence) => `${licence.label}: ${licence.number}`),
  ].filter(Boolean);
}

/** [label, value] pairs for the meta block. */
export function buyerIdentityRows(invoice = {}) {
  const place = stateName(invoice.placeOfSupply);

  return [
    invoice.buyer?.gstin && ["BUYER GSTIN:", invoice.buyer.gstin],
    invoice.docType === "credit_note" && invoice.refInvoiceNumber && ["AGAINST INVOICE:", invoice.refInvoiceNumber],
    invoice.docType === "credit_note" && ["REASON:", invoice.reason || "Cancelled"],
    invoice.docType === "tax_invoice" && place && ["SUPPLY TO:", `${place} (${invoice.placeOfSupply})`],
  ].filter(Boolean);
}

/**
 * Tax rows and the rate-wise table for a Tax Invoice or Credit Note. Empty
 * for receipts and bills of supply, and for old rows (their single GST line
 * is printed by the caller as before).
 */
export function gstSummary(invoice = {}) {
  if (invoice.docType !== "tax_invoice" && invoice.docType !== "credit_note") {
    return { rows: [], table: [], included: false };
  }

  const interState = Number(invoice.igst) > 0;
  const gross = money(Number(invoice.subtotal) - Number(invoice.discount) + Number(invoice.deliveryFee));

  return {
    rows: [
      ["TAXABLE VALUE:", money(invoice.taxableValue)],
      ...(interState
        ? [["IGST:", money(invoice.igst)]]
        : [["CGST:", money(invoice.cgst)], ["SGST:", money(invoice.sgst)]]),
      ...(Number(invoice.roundOff) ? [["ROUND OFF:", money(invoice.roundOff)]] : []),
    ],
    table: (Array.isArray(invoice.taxBreakup) ? invoice.taxBreakup : []).map((part) => ({
      hsnSac: part.hsnSac || "-",
      rate: part.rate,
      taxable: money(part.taxable),
      tax: money(part.tax),
    })),
    included: Math.abs(gross - money(invoice.total)) < 0.06,
    interState,
  };
}

/** Total in words, for everything except a plain receipt. */
export function totalInWords(invoice = {}) {
  return invoice.docType && invoice.docType !== "receipt" ? amountInWords(invoice.total) : "";
}

export function footerNoteLines(invoice = {}) {
  const seller = invoice.seller;

  return [seller?.termsNote, seller?.footerNote].filter(Boolean);
}

export function signatoryLines(invoice = {}) {
  const seller = invoice.seller;

  return seller?.signatoryName ? [`For ${seller.name || ""}`.trim(), seller.signatoryName] : [];
}
