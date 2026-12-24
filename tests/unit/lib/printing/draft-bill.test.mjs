import assert from "node:assert/strict";
import test from "node:test";
import "../../../integration/resolve-aliases.mjs";

const { buildOrderBillBytes } = await import("../../../../lib/printing/escpos.js");
const { sellerFromTaxSettings } = await import("../../../../lib/pos/seller-tax.js");

const printable = (bytes) => Buffer.from(bytes).toString("latin1").replace(/[^\x20-\x7e\n]/g, "");

const order = {
  token: "A12",
  mode: "pickup",
  items: [{ name: "Cake", qty: 1, unitPrice: 500 }],
  subtotal: 500,
  total: 500,
};

test("a draft bill prints a Bill title, the seller GSTIN and the buyer GSTIN", () => {
  const text = printable(
    buildOrderBillBytes({
      order: { ...order, docTypeOverride: "tax_invoice", buyerGstin: "29AAPFU0939F1ZR" },
      tenant: { name: "Acme", seller: { gstin: "27AAPFU0939F1ZV", pan: "AAPFU0939F", licences: [] } },
    }),
  );

  assert.ok(text.includes("GSTIN: 27AAPFU0939F1ZV"));
  assert.ok(text.includes("TAX INVOICE"));
  assert.ok(/BUYER GSTIN:\s+29AAPFU0939F1ZR/.test(text));
});

test("without a seller or choice a draft bill is simply BILL", () => {
  const text = printable(buildOrderBillBytes({ order, tenant: { name: "Acme" } }));

  assert.ok(!text.includes("GSTIN"));
  assert.ok(/BILL\n/.test(text));
  assert.ok(!text.includes("TAX INVOICE") && !text.includes("RECEIPT"));
});

test("seller block comes from the tax settings only when there is something to show", () => {
  assert.equal(sellerFromTaxSettings(null), null);
  assert.equal(sellerFromTaxSettings({ gstRegistered: false, gstin: "27AAPFU0939F1ZV", pan: "", licences: [] }), null);
  assert.deepEqual(sellerFromTaxSettings({ gstRegistered: true, gstin: "27AAPFU0939F1ZV", pan: "AAPFU0939F", licences: [] }), {
    gstin: "27AAPFU0939F1ZV",
    pan: "AAPFU0939F",
    licences: [],
  });
});
