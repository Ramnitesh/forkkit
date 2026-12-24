import assert from "node:assert/strict";
import test from "node:test";
import "../../../integration/resolve-aliases.mjs";

const { buildInvoiceShareUrl, invoiceLinkToken } = await import("../../../../lib/orders/invoice-share.js");

test("slash-free numbers are used in links", () => {
  assert.equal(invoiceLinkToken("id-1", "INV-0001"), "INV-0001");
});

test("numbers with slashes fall back to the id", () => {
  assert.equal(invoiceLinkToken("id-1", "INV/26-27/0001"), "id-1");
  assert.equal(buildInvoiceShareUrl("shop", "id-1", "INV/26-27/0001"), "/t/shop/invoice/id-1");
});

test("no id and no number gives no link", () => {
  assert.equal(buildInvoiceShareUrl("shop", "", ""), null);
});
