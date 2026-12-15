import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCustomerQrCode,
  parseCustomerQrCode,
} from "../../../../lib/pos/customer-qr.mjs";

test("a built code parses back to the customer id", () => {
  assert.equal(parseCustomerQrCode(buildCustomerQrCode("cus_123")), "cus_123");
});

test("other text is not a customer code", () => {
  assert.equal(parseCustomerQrCode("8901234567890"), "");
  assert.equal(parseCustomerQrCode("indocia-customer:"), "");
  assert.equal(parseCustomerQrCode("indocia-customer:a b;c"), "");
  assert.equal(buildCustomerQrCode(""), "");
});

