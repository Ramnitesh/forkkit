import test from "node:test";
import assert from "node:assert/strict";

import { csvCell, rateSummaryCsv, salesRegisterCsv } from "../../../../lib/orders/invoice-export.js";

test("csv cells are quoted and formula-safe", () => {
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(csvCell(-5), "-5");
});

const inv = (extra) => ({ number: "INV/26-27/0001", issuedAt: "2026-12-01T10:00:00Z", docType: "tax_invoice", status: "issued", taxableValue: 100, cgst: 9, sgst: 9, igst: 0, roundOff: 0, total: 118, taxBreakup: [{ rate: 18, hsnSac: "9983", taxable: 100, cgst: 9, sgst: 9, igst: 0, tax: 18 }], ...extra });

test("credit notes subtract and cancelled documents carry no amounts", () => {
  const csv = salesRegisterCsv([inv({}), inv({ number: "CN/26-27/0001", docType: "credit_note", refInvoiceId: "a" }), inv({ status: "cancelled" })], new Map([["a", "INV/26-27/0001"]]));
  const lines = csv.split("\r\n");

  assert.match(lines[2], /,-100,-9,-9,0,0,-118,INV\/26-27\/0001$/);
  assert.match(lines[3], /,0,0,0,0,0,0,$/);
});

test("rate summary nets credit notes", () => {
  const csv = rateSummaryCsv([inv({}), inv({ docType: "credit_note" })]);

  assert.equal(csv.split("\r\n")[1], "9983,18,0,0,0,0,0");
});
