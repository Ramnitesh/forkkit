import test from "node:test";
import assert from "node:assert/strict";

import { computeGst, resolveLineRate } from "../../../../../lib/orders/gst/gst-calc.js";
import { isValidGstin, withCheckChar, gstinStateCode } from "../../../../../lib/orders/gst/gstin.js";
import { amountInWords } from "../../../../../lib/orders/gst/amount-in-words.js";
import { resolveDocType } from "../../../../../lib/orders/gst/doc-type.js";
import { resolvePlaceOfSupply, isIntraState } from "../../../../../lib/orders/gst/place-of-supply.js";

test("exclusive pricing: 18% on 1000 splits into CGST + SGST", () => {
  const r = computeGst({ lines: [{ amount: 1000, gstRate: 18, hsnSac: "9983" }] });

  assert.equal(r.taxableValue, 1000);
  assert.equal(r.cgst, 90);
  assert.equal(r.sgst, 90);
  assert.equal(r.igst, 0);
  assert.equal(r.total, 1180);
});

test("inter-state uses IGST only", () => {
  const r = computeGst({ lines: [{ amount: 1000, gstRate: 12 }], intraState: false });

  assert.equal(r.igst, 120);
  assert.equal(r.cgst + r.sgst, 0);
  assert.equal(r.total, 1120);
});

test("inclusive pricing backs the tax out and keeps the total", () => {
  const r = computeGst({ lines: [{ amount: 1180, gstRate: 18 }], pricesIncludeTax: true });

  assert.equal(r.taxableValue, 1000);
  assert.equal(r.taxAmount, 180);
  assert.equal(r.total, 1180);
});

test("a discount is apportioned across lines before tax and adds up exactly", () => {
  const r = computeGst({
    lines: [{ amount: 100, gstRate: 5 }, { amount: 200, gstRate: 18 }],
    discount: 30,
  });

  assert.equal(r.discount, 30);
  assert.equal(r.taxableValue, 270);
  assert.equal(r.rows[0].taxable + r.rows[1].taxable, 270);
  assert.equal(r.total, r.taxableValue + r.taxAmount);
});

test("not registered: no tax, total is the net", () => {
  const r = computeGst({ lines: [{ amount: 500, gstRate: 18 }], registered: false, deliveryFee: 40 });

  assert.equal(r.taxAmount, 0);
  assert.equal(r.total, 540);
  assert.equal(r.hasTaxableLines, false);
});

test("product rate 0 is honoured over the tenant default; blank falls back", () => {
  assert.equal(resolveLineRate(0, 18), 0);
  assert.equal(resolveLineRate(null, 18), 18);
  assert.equal(resolveLineRate(undefined, 5), 5);
});

test("rate-wise breakup groups lines and includes delivery", () => {
  const r = computeGst({
    lines: [{ amount: 100, gstRate: 5, hsnSac: "1905" }, { amount: 100, gstRate: 5, hsnSac: "1905" }],
    deliveryFee: 50,
    deliveryGstRate: 18,
  });

  assert.equal(r.breakup.length, 2);
  assert.equal(r.breakup[0].taxable, 200);
  assert.equal(r.breakup[1].rate, 18);
});

test("round total adjusts to a whole rupee and records the round-off", () => {
  const r = computeGst({ lines: [{ amount: 99.5, gstRate: 5 }], roundTotal: true });

  assert.equal(Number.isInteger(r.total), true);
  assert.equal(Math.round((r.total - (r.taxableValue + r.taxAmount)) * 100) / 100, r.roundOff);
});

test("GSTIN validation checks shape, state and check character", () => {
  const good = withCheckChar("27AAPFU0939F1Z");

  assert.equal(isValidGstin(good), true);
  assert.equal(isValidGstin(`${good.slice(0, 14)}${good[14] === "A" ? "B" : "A"}`), false);
  assert.equal(isValidGstin("99AAPFU0939F1ZV"), false);
  assert.equal(isValidGstin("not a gstin"), false);
  assert.equal(gstinStateCode(good), "27");
});

test("amount in words uses the Indian numbering system", () => {
  assert.equal(amountInWords(1180), "Rupees One Thousand One Hundred Eighty Only");
  assert.equal(amountInWords(125000.5), "Rupees One Lakh Twenty Five Thousand and Fifty Paise Only");
  assert.equal(amountInWords(0), "Rupees Zero Only");
});

test("document type resolution", () => {
  assert.equal(resolveDocType({ registered: false }), "receipt");
  assert.equal(resolveDocType({ registered: true }), "tax_invoice");
  assert.equal(resolveDocType({ registered: true, hasTaxableLines: false }), "bill_of_supply");
  assert.equal(resolveDocType({ registered: true, hasTaxableLines: false, defaultDocType: "receipt" }), "receipt");
  assert.equal(resolveDocType({ registered: true, hasTaxableLines: false, defaultDocType: "tax_invoice" }), "bill_of_supply");
  assert.equal(resolveDocType({ registered: true, composition: true }), "bill_of_supply");
  assert.equal(resolveDocType({ registered: true, override: "receipt" }), "receipt");
  assert.equal(resolveDocType({ registered: true, override: "credit_note" }), "tax_invoice");
});

test("place of supply defaults to the seller state; buyer GSTIN wins", () => {
  const gstin = withCheckChar("29AAPFU0939F1Z");

  assert.equal(resolvePlaceOfSupply({ sellerState: "27" }), "27");
  assert.equal(resolvePlaceOfSupply({ sellerState: "27", buyerGstin: gstin }), "29");
  assert.equal(isIntraState("27", "27"), true);
  assert.equal(isIntraState("27", "29"), false);
});
