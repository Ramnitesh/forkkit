/*
 * What made up one order's bill and how it was settled, from the stored money
 * columns. Pure and client-safe, so the account pages, invoice and print show
 * the same figures. It never recomputes a price.
 *
 * `total` is already net of the membership and manual discounts. Points and
 * wallet money come off what is left to pay, not off `total`.
 */
import { pointsValueOf } from "./points-value.js";

const amount = (value) => Math.max(0, Number(value || 0));

export function getOrderBill(order = {}) {
  const status = String(order.status || "").toLowerCase();
  const paymentStatus = String(order.paymentStatus || "").toLowerCase();

  const membershipCredit = amount(order.membershipWalletPaid);
  /* walletApplied includes the membership draw; never show the same money twice. */
  const wallet = amount(amount(order.walletApplied) - membershipCredit);
  const pointsRedeemed = amount(order.pointsRedeemed);
  const pointsValue = pointsValueOf(order);

  const beforeTotal = [
    ["membershipDiscount", "Membership discount", -amount(order.membershipDiscount)],
    ["manualDiscount", "Discount", -amount(order.manualDiscount)],
    ["tax", "GST", amount(order.taxAmount)],
  ];

  const settled = [
    ["points", `Points redeemed (${pointsRedeemed})`, pointsValue],
    ["membershipCredit", "Paid from membership", membershipCredit],
    ["wallet", "Paid from wallet", wallet],
    ["paid", "Paid", amount(order.paymentAmount)],
  ];

  const toLines = (rows) =>
    rows.filter(([, , value]) => value !== 0).map(([key, label, value]) => ({ key, label, amount: value }));

  const closed = status === "cancelled" || paymentStatus === "paid" || paymentStatus === "refunded";
  const amountDue = closed
    ? 0
    : amount(amount(order.total) - pointsValue - amount(order.walletApplied) - amount(order.paymentAmount));

  const membershipPending =
    status !== "completed" &&
    status !== "cancelled" &&
    paymentStatus !== "paid" &&
    order.paymentSource === "membership" &&
    amount(order.membershipDiscount) > 0 &&
    membershipCredit === 0;

  return {
    adjustments: toLines(beforeTotal),
    payments: toLines(settled),
    pointsRedeemed,
    pointsValue,
    pointsEarned: amount(order.pointsEarned),
    amountDue,
    note: membershipPending
      ? "Your membership balance will be used when this order is completed."
      : "",
  };
}
