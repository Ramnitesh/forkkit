import test from "node:test";
import assert from "node:assert/strict";

import {
  fiscalYearFor,
  integrityProblems,
  parseSeriesNumber,
  sequenceRepairs,
} from "../../../../lib/orders/invoice-backfill.js";
import { isLegacyTaxedInvoice } from "../../../../lib/orders/gst/doc-type.js";
import { invoiceTitle } from "../../../../lib/printing/invoice-gst-layout.js";

test("fiscal year comes from the issue day, in IST", () => {
  assert.equal(fiscalYearFor({ issuedAt: "2026-03-31T20:00:00Z" }), "26-27");
  assert.equal(fiscalYearFor({ issuedAt: "2026-03-31T10:00:00Z" }), "25-26");
  assert.equal(fiscalYearFor({ issuedAt: "", createdAt: "2026-12-01T00:00:00Z" }), "26-27");
  assert.equal(fiscalYearFor({ issuedAt: "not a date" }), null);
});

test("series numbers parse; the old daily format does not", () => {
  assert.deepEqual(parseSeriesNumber("INV/26-27/0042"), { prefix: "INV", fiscalYear: "26-27", sequence: 42 });
  assert.deepEqual(parseSeriesNumber("AB/26-27/12345"), { prefix: "AB", fiscalYear: "26-27", sequence: 12345 });
  assert.equal(parseSeriesNumber("INV-181126-0001"), null);
  assert.equal(parseSeriesNumber(""), null);
});

test("a counter at or behind the highest issued number is pushed past it", () => {
  const invoices = [
    { tenantId: "t1", docType: "tax_invoice", number: "INV/26-27/0001" },
    { tenantId: "t1", docType: "tax_invoice", number: "INV/26-27/0007" },
    { tenantId: "t1", docType: "receipt", number: "RCP/26-27/0003" },
    { tenantId: "t1", docType: "receipt", number: "INV-181126-0001" },
    { tenantId: "t2", docType: "tax_invoice", number: "INV/26-27/0002" },
  ];
  const sequences = [
    { tenantId: "t1", docType: "tax_invoice", fiscalYear: "26-27", nextNumber: 5 },
    { tenantId: "t1", docType: "receipt", fiscalYear: "26-27", nextNumber: 4 },
  ];

  const repairs = sequenceRepairs(invoices, sequences);

  assert.deepEqual(
    repairs.map((r) => [r.tenantId, r.docType, r.from, r.to]),
    [["t1", "tax_invoice", 5, 8], ["t2", "tax_invoice", null, 3]],
  );
});

test("healthy counters need no repair", () => {
  const invoices = [{ tenantId: "t1", docType: "tax_invoice", number: "INV/26-27/0003" }];
  const sequences = [{ tenantId: "t1", docType: "tax_invoice", fiscalYear: "26-27", nextNumber: 4 }];

  assert.deepEqual(sequenceRepairs(invoices, sequences), []);
});

test("integrity: a sound tax invoice has no problems", () => {
  const sound = { docType: "tax_invoice", seller: { gstin: "27AAPFU0939F1ZV" }, taxableValue: 100, cgst: 9, sgst: 9, igst: 0, roundOff: 0, total: 118 };

  assert.deepEqual(integrityProblems(sound), []);
  assert.deepEqual(integrityProblems({ docType: "receipt", total: 50 }), []);
});

test("integrity: mismatched totals, missing GSTIN, mixed tax and orphan credit notes are flagged", () => {
  const broken = { docType: "tax_invoice", seller: {}, taxableValue: 100, cgst: 9, sgst: 9, igst: 18, roundOff: 0, total: 118 };
  const problems = integrityProblems(broken);

  assert.equal(problems.length, 3);
  assert.ok(problems.some((p) => p.includes("seller GSTIN")));
  assert.ok(problems.some((p) => p.includes("both CGST/SGST and IGST")));
  assert.ok(integrityProblems({ docType: "credit_note", seller: { gstin: "x" }, total: 0, refInvoiceId: null }).some((p) => p.includes("original")));
});

test("pre-GST invoices that charged tax keep their heading and GST line", () => {
  assert.equal(isLegacyTaxedInvoice({ docType: "receipt", taxAmount: 25 }), true);
  assert.equal(isLegacyTaxedInvoice({ taxAmount: 25 }), true);
  assert.equal(isLegacyTaxedInvoice({ docType: "receipt", taxAmount: 0 }), false);
  assert.equal(isLegacyTaxedInvoice({ docType: "tax_invoice", taxAmount: 25 }), false);

  assert.equal(invoiceTitle({ docType: "receipt", taxAmount: 25 }), "Tax Invoice");
  assert.equal(invoiceTitle({ docType: "receipt", taxAmount: 0 }), "Receipt");
});
