import test from "node:test";
import assert from "node:assert/strict";

import { buildInvoiceTax } from "../../../../lib/orders/invoice-tax.js";
import { normalizeTaxSettings } from "../../../../lib/orders/gst/tax-settings.js";
import { allocateInvoiceNumber } from "../../../../lib/orders/invoice-numbering.js";
import { fiscalYearLabel } from "../../../../lib/orders/gst/fiscal-year.js";

const registered = normalizeTaxSettings({ gstRegistered: true, gstin: "", legalName: "Acme", stateCode: "27", defaultGstRate: 18 });
const order = (extra = {}) => ({
  items: [{ name: "Cake", qty: 2, unitPrice: 500, productId: "p1" }],
  subtotal: 1000, deliveryFee: 0, taxAmount: 0, taxRate: 0, total: 1000, ...extra,
});

test("unregistered tenant gets a receipt with no tax", () => {
  const r = buildInvoiceTax({ order: order(), settings: normalizeTaxSettings(null) });

  assert.equal(r.docType, "receipt");
  assert.equal(r.taxAmount, 0);
  assert.equal(r.total, 1000);
});

test("order charged no tax: tax is backed out of what was paid, total unchanged", () => {
  const r = buildInvoiceTax({ order: order(), settings: registered });

  assert.equal(r.docType, "tax_invoice");
  assert.equal(r.total, 1000);
  assert.equal(Math.round((r.taxableValue + r.taxAmount) * 100) / 100, 1000);
  assert.equal(r.cgst, r.sgst);
});

test("order charged flat 5% tax: matches the amount paid", () => {
  const r = buildInvoiceTax({ order: order({ taxRate: 5, taxAmount: 50, total: 1050 }), settings: { ...registered, defaultGstRate: 0 } });

  assert.equal(r.taxableValue, 1000);
  assert.equal(r.taxAmount, 50);
  assert.equal(r.total, 1050);
});

test("online store order for a business that prices exclusive: the listed price is final", () => {
  /* Checkout stores taxAmount 0 and the shopper paid the listed price; the invoice backs GST out of it. */
  const exclusive = { ...registered, pricesIncludeTax: false, defaultGstRate: 18 };
  const r = buildInvoiceTax({ order: order({ taxAmount: 0, taxRate: 0, total: 1000 }), settings: exclusive });

  assert.equal(r.total, 1000);
  assert.equal(r.pricesIncludeTax, true);
  assert.equal(r.taxableValue, 847.46);
  assert.equal(r.taxAmount, 152.54);
  assert.equal(Math.round((r.taxableValue + r.taxAmount) * 100) / 100, 1000);
});

test("per-product rate and HSN come from the catalog; inter-state gives IGST", () => {
  const products = new Map([["p1", { gstRate: 12, hsnSac: "1905", taxInclusive: false }]]);
  const r = buildInvoiceTax({
    order: order({ taxRate: 12, taxAmount: 120, total: 1120, placeOfSupply: "29" }),
    settings: registered,
    products,
  });

  assert.equal(r.igst, 120);
  assert.equal(r.cgst, 0);
  assert.equal(r.taxBreakup[0].hsnSac, "1905");
});

test("plan without GST invoicing falls back to a receipt", () => {
  assert.equal(buildInvoiceTax({ order: order(), settings: registered, gstAllowed: false }).docType, "receipt");
});

test("fiscal year rolls over on 1 April IST", () => {
  assert.equal(fiscalYearLabel(new Date("2026-03-31T10:00:00Z")), "25-26");
  assert.equal(fiscalYearLabel(new Date("2026-04-01T10:00:00Z")), "26-27");
});

test("invoice numbers format as PREFIX/FY/0001", async () => {
  const client = { query: async () => ({ rows: [{ sequence: 7 }] }) };
  const date = new Date("2026-12-23T10:00:00Z");

  assert.equal((await allocateInvoiceNumber(client, { tenantId: "t", docType: "tax_invoice", date })).number, "INV/26-27/0007");
  assert.equal((await allocateInvoiceNumber(client, { tenantId: "t", docType: "credit_note", prefix: "AB", date })).number, "ABC/26-27/0007");
});

test("a custom prefix gives every document type its own series, so numbers never collide", async () => {
  const { seriesPrefix } = await import("../../../../lib/orders/invoice-numbering.js");
  const heads = ["tax_invoice", "bill_of_supply", "receipt", "credit_note"].map((type) => seriesPrefix(type, "HR"));

  assert.deepEqual(heads, ["HR", "HRB", "HRR", "HRC"]);
  assert.equal(new Set(heads).size, 4);
  assert.deepEqual(["tax_invoice", "receipt"].map((type) => seriesPrefix(type, "")), ["INV", "RCP"]);
  assert.ok(`${seriesPrefix("receipt", "ABCD")}/26-27/0001`.length <= 16);
});
