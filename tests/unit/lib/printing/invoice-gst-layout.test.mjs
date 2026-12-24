import test from "node:test";
import assert from "node:assert/strict";

import {
  buyerIdentityRows,
  draftBillTitle,
  footerNoteLines,
  gstSummary,
  invoiceTitle,
  sellerIdentityLines,
  signatoryLines,
  totalInWords,
} from "../../../../lib/printing/invoice-gst-layout.js";

const taxInvoice = {
  docType: "tax_invoice",
  number: "INV/26-27/0001",
  subtotal: 1000,
  discount: 0,
  deliveryFee: 0,
  total: 1180,
  taxableValue: 1000,
  cgst: 90,
  sgst: 90,
  igst: 0,
  roundOff: 0,
  placeOfSupply: "27",
  taxBreakup: [{ rate: 18, hsnSac: "9983", taxable: 1000, tax: 180 }],
  seller: {
    name: "Acme",
    gstin: "27AAPFU0939F1ZV",
    pan: "AAPFU0939F",
    licences: [{ label: "FSSAI", number: "123" }],
    footerNote: "Thanks",
    termsNote: "No returns",
    signatoryName: "R Kumar",
  },
  buyer: { gstin: "29AAPFU0939F1ZR" },
};

test("titles follow the document type, with a fallback for old rows", () => {
  assert.equal(invoiceTitle({ docType: "bill_of_supply" }), "Bill of Supply");
  assert.equal(invoiceTitle({ docType: "credit_note" }), "Credit Note");
  assert.equal(invoiceTitle({ taxAmount: 10 }), "Tax Invoice");
  assert.equal(invoiceTitle({}), "Receipt");
  assert.equal(draftBillTitle({}), "Bill");
  assert.equal(draftBillTitle({ docTypeOverride: "tax_invoice" }), "Tax Invoice");
});

test("seller and buyer identity lines", () => {
  assert.deepEqual(sellerIdentityLines(taxInvoice), ["GSTIN: 27AAPFU0939F1ZV", "PAN: AAPFU0939F", "FSSAI: 123"]);
  assert.deepEqual(sellerIdentityLines({}), []);
  assert.deepEqual(buyerIdentityRows(taxInvoice).map(([label]) => label), ["BUYER GSTIN:", "SUPPLY TO:"]);
});

test("intra-state tax invoice shows CGST and SGST with the rate table", () => {
  const gst = gstSummary(taxInvoice);

  assert.deepEqual(gst.rows.map(([label]) => label), ["TAXABLE VALUE:", "CGST:", "SGST:"]);
  assert.equal(gst.table[0].hsnSac, "9983");
  assert.equal(gst.included, false);
});

test("inter-state shows IGST; an inclusive bill says GST is included", () => {
  const gst = gstSummary({ ...taxInvoice, cgst: 0, sgst: 0, igst: 180, total: 1000 });

  assert.deepEqual(gst.rows.map(([label]) => label), ["TAXABLE VALUE:", "IGST:"]);
  assert.equal(gst.included, true);
});

test("receipts and bills of supply carry no GST rows or words", () => {
  for (const docType of ["receipt", "bill_of_supply"]) {
    assert.deepEqual(gstSummary({ ...taxInvoice, docType }).rows, []);
  }

  assert.equal(totalInWords({ docType: "receipt", total: 10 }), "");
  assert.equal(totalInWords({ total: 10 }), "");
  assert.equal(totalInWords(taxInvoice), "Rupees One Thousand One Hundred Eighty Only");
});

test("footer notes and signatory", () => {
  assert.deepEqual(footerNoteLines(taxInvoice), ["No returns", "Thanks"]);
  assert.deepEqual(signatoryLines(taxInvoice), ["For Acme", "R Kumar"]);
  assert.deepEqual(signatoryLines({}), []);
});
