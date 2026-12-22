/*
 * ONE payment-state resolver for every screen.
 *
 * The orders list, the detail view and the POS register must not decide
 * independently what a record's money columns "mean" - two judges with two
 * rule sets are how a row ended up reading "Nothing to pay" while the same
 * record sat open in the register as "Payment refunded".
 *
 * Pure function, no JSX, safe to import from client components.
 * Returns { key, label, detail? }:
 *
 *   paid / partial / wallet / membership / cod / pending / unpaid
 *     open records, as before
 *   refunded
 *     cancelled AND money actually went back (wallet ledger, or the
 *     `refunded` payment flag the server writes when an external
 *     collection is returned)
 *   nothing
 *     cancelled AND no money was ever taken - nothing to refund
 */

import { payableTotal } from "./points-value.js";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export function getOrderPaymentState(order) {
  const walletPaid = Math.max(0, Number(order?.walletApplied || 0));

  const membershipWalletPaid = Math.max(
    0,
    Number(order?.membershipWalletPaid || 0),
  );

  const membershipDiscount = Math.max(
    0,
    Number(order?.membershipDiscount || 0),
  );

  const paymentStatus = String(order?.paymentStatus || "unpaid").toLowerCase();

  const paid = Math.max(0, Number(order?.paymentAmount || 0));
  const total = payableTotal(order);

  const isCod = String(order?.paymentMethod || "").toLowerCase() === "cod";

  if (String(order?.status || "").toLowerCase() === "cancelled") {
    const moneyMoved = walletPaid > 0 || membershipWalletPaid > 0;

    if (!moneyMoved && paymentStatus !== "refunded") {
      return { key: "nothing", label: "Nothing to pay", detail: null };
    }

    const refunded = walletPaid + membershipWalletPaid;

    return {
      key: "refunded",
      label: "Payment refunded",
      detail: refunded > 0 ? inr(refunded) : null,
    };
  }

  if (walletPaid > 0 || membershipWalletPaid > 0) {
    const figure = walletPaid > 0 ? walletPaid : membershipWalletPaid;

    return {
      key: "wallet",
      label: membershipWalletPaid > 0 ? "Membership" : "Wallet",
      detail: inr(figure),
    };
  }

  /*
   * A bill left on the customer's account. The order is settled as far as the
   * sale goes (key "paid", so nothing tries to collect it again), but it is
   * not shown as plain Paid: `tone` picks the badge, the label says what is
   * still owed by the customer.
   */
  const onAccount = (Array.isArray(order?.payments) ? order.payments : [])
    .filter((row) => row?.method === "outstanding")
    .reduce((sum, row) => sum + Math.max(0, Number(row.amount || 0)), 0);

  if (onAccount > 0 && paymentStatus === "paid") {
    const ownPaid =
      Math.max(0, paid - Math.max(0, Number(order?.duesCollected || 0))) +
      walletPaid +
      membershipWalletPaid;

    return ownPaid > 0.009
      ? { key: "paid", tone: "partial", label: "Part paid", detail: `${inr(onAccount)} outstanding` }
      : { key: "paid", tone: "outstanding", label: "Outstanding", detail: inr(onAccount) };
  }

  const short = total > 0 && paid > 0 && paid < total;

  if (paymentStatus === "paid") {
    return {
      key: short ? "partial" : "paid",
      label: short ? "Partial" : "Paid",
      detail: short ? inr(paid) : null,
    };
  }

  if (paid > 0) {
    return { key: "partial", label: "Partial", detail: inr(paid) };
  }

  if (paymentStatus === "pending") {
    return { key: "pending", label: "Pending payment", detail: null };
  }

  if (membershipDiscount > 0) {
    return { key: "membership", label: "Membership", detail: null };
  }

  if (isCod) {
    return { key: "cod", label: "COD", detail: null };
  }

  return { key: "unpaid", label: "Unpaid", detail: null };
}
