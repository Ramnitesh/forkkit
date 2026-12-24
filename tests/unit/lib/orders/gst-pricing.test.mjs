import test from "node:test";
import assert from "node:assert/strict";

import { computeOrderPricing } from "../../../../lib/orders/order-pricing.js";
import { gstLinesFromItems } from "../../../../lib/orders/gst/gst-lines.js";
import { buildInvoiceTax } from "../../../../lib/orders/invoice-tax.js";
import { normalizeTaxSettings } from "../../../../lib/orders/gst/tax-settings.js";

const items = [
  { productId: "cake", name: "Cake", qty: 1, unitPrice: 500 },
  { productId: "bread", name: "Bread", qty: 2, unitPrice: 50 },
];
const products = new Map([
  ["cake", { gstRate: 18, hsnSac: "1905", taxInclusive: null }],
  ["bread", { gstRate: 0, hsnSac: "1905", taxInclusive: null }],
]);

const gst = (extra = {}) => ({
  lines: gstLinesFromItems(items, products),
  defaultRate: 5,
  pricesIncludeTax: false,
  intraState: true,
  ...extra,
});

test("without a GST context the old flat register rate still applies", () => {
  const p = computeOrderPricing({ subtotal: 600, taxRate: 5 });

  assert.equal(p.taxAmount, 30);
  assert.equal(p.total, 630);
  assert.equal(p.gstApplied, undefined);
});

test("exclusive: each line is taxed at its own rate and added on top", () => {
  const p = computeOrderPricing({ subtotal: 600, gst: gst() });

  assert.equal(p.gstApplied, true);
  assert.equal(p.taxAmount, 90);
  assert.equal(p.total, 690);
  assert.equal(p.taxRate, 15);
  assert.equal(p.gstIncluded, 0);
  assert.equal(p.gstRates.reduce((sum, entry) => sum + entry.tax, 0), 90);
  assert.ok(p.gstRates.every((entry) => entry.rate > 0));
});

test("a product rate of 0 stays 0 even with a business default", () => {
  const p = computeOrderPricing({ subtotal: 100, gst: gst({ lines: gstLinesFromItems([items[1]], products) }) });

  assert.equal(p.taxAmount, 0);
  assert.equal(p.total, 100);
});

test("inclusive: the price is the total and no tax is added on top", () => {
  const p = computeOrderPricing({ subtotal: 600, gst: gst({ pricesIncludeTax: true }) });

  assert.equal(p.taxAmount, 0);
  assert.equal(p.total, 600);
});

test("discount reduces the taxable value before tax", () => {
  const p = computeOrderPricing({ subtotal: 600, manualDiscount: 60, gst: gst() });

  assert.equal(p.manualDiscount, 60);
  assert.equal(p.taxAmount, 81);
  assert.equal(p.total, 621);
});

test("delivery is taxed at the default rate and included in the total", () => {
  const p = computeOrderPricing({ subtotal: 600, deliveryFee: 40, gst: gst() });

  assert.equal(p.total, 600 + 90 + 40 + 2);
});

test("an order priced this way invoices to exactly what was charged", () => {
  const pricing = computeOrderPricing({ subtotal: 600, deliveryFee: 40, manualDiscount: 30, gst: gst() });
  const settings = normalizeTaxSettings({ gstRegistered: true, gstin: "", legalName: "Acme", stateCode: "27", defaultGstRate: 5 });
  const order = { items, subtotal: 600, deliveryFee: 40, taxAmount: pricing.taxAmount, taxRate: pricing.taxRate, total: pricing.total };
  const tax = buildInvoiceTax({ order, settings, products });

  assert.equal(tax.total, pricing.total);
  assert.equal(Math.round((tax.taxableValue + tax.taxAmount) * 100) / 100, pricing.total);
  assert.equal(tax.docType, "tax_invoice");
});

test("an inclusive order invoices with the tax backed out of the same total", () => {
  const settings = normalizeTaxSettings({ gstRegistered: true, gstin: "", legalName: "Acme", stateCode: "27", defaultGstRate: 5, pricesIncludeTax: true });
  const pricing = computeOrderPricing({ subtotal: 600, gst: gst({ pricesIncludeTax: true }) });
  const order = { items, subtotal: 600, deliveryFee: 0, taxAmount: pricing.taxAmount, taxRate: pricing.taxRate, total: pricing.total };
  const tax = buildInvoiceTax({ order, settings, products });

  assert.equal(tax.total, 600);
  assert.equal(Math.round((tax.taxableValue + tax.taxAmount) * 100) / 100, 600);
  assert.ok(tax.taxAmount > 0);
});
