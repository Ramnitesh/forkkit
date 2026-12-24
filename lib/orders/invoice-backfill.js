/*
 * The decisions behind scripts/data/backfill-gst-invoices.mjs, kept pure so
 * they can be tested without a database.
 */

import { fiscalYearLabel } from "./gst/fiscal-year.js";

const money = (value) => Math.round((Number(value) || 0) * 100) / 100;

/** Financial year for an invoice that has none yet, from the day it was issued. */
export function fiscalYearFor(invoice) {
  const issued = new Date(invoice.issuedAt || invoice.createdAt);

  return Number.isNaN(issued.getTime()) ? null : fiscalYearLabel(issued);
}

/** "INV/26-27/0042" -> { prefix: "INV", fiscalYear: "26-27", sequence: 42 }. Old "INV-181126-0001" numbers do not parse. */
export function parseSeriesNumber(number) {
  const match = /^(.+)\/(\d{2}-\d{2})\/(\d+)$/.exec(String(number || ""));

  return match ? { prefix: match[1], fiscalYear: match[2], sequence: Number(match[3]) } : null;
}

/**
 * Counters that sit at or behind a number already issued in their series.
 * Handing out the next number from such a counter would repeat one, so each
 * is returned with the value it should hold: highest issued + 1.
 *
 * @param {Array<{tenantId, docType, number, fiscalYear}>} invoices
 * @param {Array<{tenantId, docType, fiscalYear, nextNumber}>} sequences
 */
export function sequenceRepairs(invoices, sequences) {
  const highest = new Map();

  for (const invoice of invoices) {
    const parsed = parseSeriesNumber(invoice.number);

    if (!parsed) continue;

    const key = [invoice.tenantId, invoice.docType, parsed.fiscalYear].join("|");

    highest.set(key, Math.max(highest.get(key) || 0, parsed.sequence));
  }

  const have = new Map(
    sequences.map((row) => [[row.tenantId, row.docType, row.fiscalYear].join("|"), Number(row.nextNumber)]),
  );

  const repairs = [];

  for (const [key, top] of highest) {
    const [tenantId, docType, fiscalYear] = key.split("|");
    const current = have.get(key);

    if (current === undefined || current <= top) {
      repairs.push({ tenantId, docType, fiscalYear, from: current ?? null, to: top + 1 });
    }
  }

  return repairs;
}

/** Problems worth a human's eye. Nothing here is changed automatically. */
export function integrityProblems(invoice) {
  const problems = [];

  if (invoice.docType === "tax_invoice" || invoice.docType === "credit_note") {
    if (!invoice.seller?.gstin) problems.push("no seller GSTIN on a GST document");

    const parts = money(invoice.taxableValue) + money(invoice.cgst) + money(invoice.sgst) + money(invoice.igst) + money(invoice.roundOff);

    if (Math.abs(parts - money(invoice.total)) > 0.05) {
      problems.push(`taxable value + tax + round-off is ${money(parts)}, total is ${money(invoice.total)}`);
    }

    if (money(invoice.cgst) + money(invoice.sgst) > 0 && money(invoice.igst) > 0) {
      problems.push("both CGST/SGST and IGST are charged");
    }
  }

  if (invoice.docType === "credit_note" && !invoice.refInvoiceId) problems.push("credit note without an original invoice");

  return problems;
}
