import test from "node:test";
import assert from "node:assert/strict";
import { amountStillOwed, payableTotal } from "../../../../lib/payments/points-value.js";
import { getOrderPaymentState } from "../../../../lib/payments/order-payment-state.js";

const order = { total: 500, discount: 50, pointsRedeemed: 50 };

test("redeemed points come off what is payable", () => {
  assert.equal(payableTotal(order), 450);
});

test("a discount without redeemed points is already in the total", () => {
  assert.equal(payableTotal({ total: 500, discount: 50 }), 500);
});

test("paying the amount after points reads as paid, not partial", () => {
  const state = getOrderPaymentState({ ...order, paymentStatus: "paid", paymentAmount: 450 });
  assert.equal(state.key, "paid");
});

test("a membership draw takes only what is left after points, wallet and cash", () => {
  assert.equal(amountStillOwed({ ...order, walletApplied: 100 }), 350);
  assert.equal(amountStillOwed({ ...order, paymentStatus: "paid", paymentAmount: 200 }), 250);
  assert.equal(amountStillOwed({ ...order, walletApplied: 450 }), 0);
  assert.equal(amountStillOwed({ ...order, paymentStatus: "unpaid", paymentAmount: 200 }), 450);
});
