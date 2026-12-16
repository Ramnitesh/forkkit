import test from "node:test";
import assert from "node:assert/strict";
import { getOrderBill } from "../../../../lib/payments/order-bill.js";

const values = (lines) => Object.fromEntries(lines.map((line) => [line.key, line.amount]));

test("membership credit is not counted again as wallet money", () => {
  const bill = getOrderBill({ total: 500, walletApplied: 300, membershipWalletPaid: 200 });
  assert.deepEqual(values(bill.payments), { membershipCredit: 200, wallet: 100 });
  assert.equal(bill.amountDue, 200);
});

test("points come off what is due, and only when redeemed", () => {
  assert.equal(getOrderBill({ total: 500, discount: 50, pointsRedeemed: 50 }).amountDue, 450);
  assert.equal(getOrderBill({ total: 500, discount: 50 }).amountDue, 500);
});

test("a pending membership order says the balance is used on completion", () => {
  const order = { total: 500, status: "pending", paymentSource: "membership", membershipDiscount: 50 };
  assert.ok(getOrderBill(order).note);
  assert.equal(getOrderBill({ ...order, status: "completed" }).note, "");
});

test("a paid or cancelled order has nothing due", () => {
  assert.equal(getOrderBill({ total: 500, paymentStatus: "paid" }).amountDue, 0);
  assert.equal(getOrderBill({ total: 500, status: "cancelled" }).amountDue, 0);
});

test("each recorded payment is its own history line", () => {
  const bill = getOrderBill({
    total: 500,
    paymentStatus: "paid",
    paymentAmount: 500,
    payments: [{ method: "cash", amount: 200 }, { method: "upi", amount: 300 }],
  });
  assert.deepEqual(
    bill.payments.map((line) => [line.label, line.amount]),
    [["Paid by Cash", 200], ["Paid by UPI", 300]],
  );
});

test("money with no recorded row still shows", () => {
  const bill = getOrderBill({
    total: 500,
    paymentStatus: "paid",
    paymentAmount: 500,
    payments: [{ method: "upi", amount: 100 }],
  });
  assert.deepEqual(values(bill.payments), { paid: 400, "paid-0": 100 });
});

test("items added after payment are still owed", () => {
  assert.equal(getOrderBill({ total: 500, paymentStatus: "paid", paymentAmount: 300 }).amountDue, 200);
  assert.equal(getOrderBill({ total: 500, paymentStatus: "paid", paymentAmount: 500 }).amountDue, 0);
});
