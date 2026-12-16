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
