import assert from "node:assert/strict";
import { test } from "node:test";
import { asksForWalletPayment } from "../../../../lib/growth/wallet-payment-guard.js";

test("detects a wallet payment on the request or on any contributor", () => {
  assert.equal(asksForWalletPayment({ paymentType: "wallet" }), true);
  assert.equal(asksForWalletPayment({ contributions: [{ paymentType: "manual" }, { paymentType: "wallet" }] }), true);
});

test("cash and UPI requests, and requests with no payment, are not wallet payments", () => {
  assert.equal(asksForWalletPayment({ paymentType: "manual" }), false);
  assert.equal(asksForWalletPayment({ contributions: [{ paymentType: "manual" }] }), false);
  assert.equal(asksForWalletPayment({}), false);
  assert.equal(asksForWalletPayment(null), false);
});
