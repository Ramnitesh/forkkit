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

const METHOD_LABELS = { cash: "Cash", upi: "UPI", card: "Card", other: "Other" };

/*
 * The money collected outside the wallet and membership, one line per payment
 * so a part or split payment reads as its history. Falls back to one total
 * when the stored rows don't add up to `paymentAmount`.
 */
function externalLines(order) {
  const total = amount(order.paymentAmount);
  if (!total) return [];

  const rows = (Array.isArray(order.payments) ? order.payments : []).filter(
    (row) =>
      row &&
      row.method !== "membership" &&
      row.method !== "outstanding" &&
      amount(row.amount) > 0,
  );
  const recorded = rows.reduce((sum, row) => sum + amount(row.amount), 0);

  if (!rows.length || recorded > total + 0.01) {
    const type = String(order.paymentType || "").toLowerCase();
    const paid = String(order.paymentStatus || "").toLowerCase() === "paid";
    const label = paid && METHOD_LABELS[type] ? `Paid by ${METHOD_LABELS[type]}` : "Paid";
    return [{ key: "paid", label, amount: total }];
  }

  const lines = rows.map((row, index) => ({
    key: `paid-${index}`,
    label: `Paid by ${METHOD_LABELS[row.method] || "Other"}`,
    amount: amount(row.amount),
    ...(row.at ? { at: row.at } : {}),
  }));
  const earlier = Math.round((total - recorded) * 100) / 100;

  return earlier > 0.009 ? [{ key: "paid", label: "Paid", amount: earlier }, ...lines] : lines;
}

/* The part of the bill left on the customer's account (Outstanding method). */
function onAccountOf(order) {
  return (Array.isArray(order.payments) ? order.payments : [])
    .filter((row) => row?.method === "outstanding")
    .reduce((sum, row) => sum + amount(row.amount), 0);
}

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
  ];

  const toLines = (rows) =>
    rows.filter(([, , value]) => value !== 0).map(([key, label, value]) => ({ key, label, amount: value }));

  /*
   * "Paid" closes the bill unless the recorded money falls short of it: items
   * added after payment are still owed.
   */
  const paidInFull = paymentStatus === "paid" && !amount(order.paymentAmount);
  const closed = status === "cancelled" || paymentStatus === "refunded" || paidInFull;
  /* Money taken for the customer's earlier dues does not pay this bill. */
  const duesCollected = amount(order.duesCollected);
  const onAccount = onAccountOf(order);
  const short =
    amount(order.total) -
    pointsValue -
    amount(order.walletApplied) -
    Math.max(0, amount(order.paymentAmount) - duesCollected) -
    onAccount;
  const amountDue = closed || short < 0.01 ? 0 : Math.round(short * 100) / 100;

  const membershipPending =
    status !== "completed" &&
    status !== "cancelled" &&
    paymentStatus !== "paid" &&
    order.paymentSource === "membership" &&
    amount(order.membershipDiscount) > 0 &&
    membershipCredit === 0;

  return {
    adjustments: toLines(beforeTotal),
    payments: [
      ...toLines(settled),
      ...externalLines(order),
      ...(duesCollected > 0
        ? [{ key: "duesCollected", label: "Includes previous outstanding", amount: duesCollected }]
        : []),
      ...(onAccount > 0
        ? [{ key: "onAccount", label: "On account (outstanding)", amount: onAccount }]
        : []),
    ],
    onAccount,
    duesCollected,
    pointsRedeemed,
    pointsValue,
    pointsEarned: amount(order.pointsEarned),
    amountDue,
    note: membershipPending
      ? "Your membership balance will be used when this order is completed."
      : "",
  };
}
