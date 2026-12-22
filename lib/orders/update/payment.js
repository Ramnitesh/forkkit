/*
 * Payment rows, type, source, amount and status on an edit.
 */
import { payableTotal } from "@/lib/payments/points-value";
import { PAYMENT_SOURCES, normalizePaymentSource } from "@/lib/payments/payment-source";
import { externalPaymentsTotal, normalizeOrderPayments, paymentsTotal } from "@/lib/payments/order-payments";
import { stampPayments } from "@/lib/payments/payment-stamps";
import { outstandingRowsTotal } from "@/lib/payments/customer-outstanding";

export async function applyPayment({ body, beforeSnapshot, membership, recomputedTotal, draft, effectiveCustomerId = null }) {
  const { setParts, values, events, paymentChanged_fields } = draft;

  /* -------------------------------------------------------
     PAYMENT
  ------------------------------------------------------- */


  /*
   * Previous outstanding cleared together with this bill. The rows below then
   * add up to the bill plus this figure. The customer's balance is moved in
   * saveDraft, in one transaction with the order.
   */
  let duesCollected = Math.max(0, Number(beforeSnapshot.duesCollected || 0));

  if (body.duesCollected !== undefined) {
    const requested = Math.round(Number(body.duesCollected || 0) * 100) / 100;

    if (!Number.isFinite(requested) || requested < 0) {
      return { error: "Invalid outstanding amount", status: 400 };
    }

    if (requested > 0 && !effectiveCustomerId) {
      return { error: "Add a customer to collect their outstanding", status: 400 };
    }

    if (requested > 0 && body.payments === undefined) {
      return { error: "Outstanding is collected together with a payment", status: 400 };
    }

    duesCollected = requested;
    setParts.push(`"duesCollected"=$${draft.index++}`);
    values.push(requested);
  }

  if (body.payments !== undefined) {
    const parsedPayments = normalizeOrderPayments(body.payments);

    if (!parsedPayments.ok) {
      return { error: parsedPayments.error, status: 400 };
    }

    const payments = stampPayments(parsedPayments.payments, beforeSnapshot.payments);
    const allocated = paymentsTotal(payments);
    const targetTotal = payableTotal({
      ...beforeSnapshot,
      total: recomputedTotal === null ? beforeSnapshot.total : recomputedTotal,
    });

    /*
     * A record may already carry wallet money (a pot draw) before this
     * write. The external rows then only need to cover what the pot has NOT
     * settled - e.g. new items added to a wallet-paid bill are collected on
     * cash / UPI / card. With no wallet money this is exactly the old
     * "rows must add up to the total" rule.
     */
    const walletCovered = Math.max(
      0,
      Number(beforeSnapshot.walletApplied || 0),
    );

    const externalTarget =
      Math.max(0, Math.round((targetTotal - walletCovered) * 100) / 100);

    if (payments.length && Math.abs(allocated - (externalTarget + duesCollected)) > 0.01) {
      return { error: "Payment rows must add up to the order total", status: 400 };
    }

    const onAccount = outstandingRowsTotal(payments);

    if (onAccount > 0) {
      if (!effectiveCustomerId) {
        return { error: "Add a customer to put a bill on outstanding", status: 400 };
      }

      if (
        body.paymentAmount !== undefined &&
        Math.abs(Number(body.paymentAmount) - externalPaymentsTotal(payments)) > 0.01
      ) {
        return { error: "Payment amount must not include the outstanding part", status: 400 };
      }
    }

    if (
      payments.some((payment) => payment.method === "membership") &&
      !(beforeSnapshot.membershipId || membership?.membershipId)
    ) {
      return { error: "This customer has no membership to charge", status: 400 };
    }

    /*
     * Membership credit is drawn once, when the record completes. A
     * completed bill therefore cannot record a membership payment now:
     * the draw has already happened (so this would mark money collected
     * that never moved) or the record was settled from another pot (so
     * the allowance was deliberately left alone). Either way the credit
     * cannot be spent from here.
     */
    if (
      String(beforeSnapshot.status || "").toLowerCase() === "completed" &&
      payments.some((payment) => payment.method === "membership")
    ) {
      return { error: "Membership credit is settled when an order completes, so it can't be used on this bill now", status: 400 };
    }

    setParts.push(`"payments"=$${draft.index++}::jsonb`);
    values.push(JSON.stringify(payments));

    paymentChanged_fields.push("split");

    if (body.paymentAmount === undefined) {
      setParts.push(`"paymentAmount"=$${draft.index++}`);
      values.push(externalPaymentsTotal(payments));
    }

    if (body.paymentStatus === undefined) {
      const nextStatus = payments.length ? "paid" : "unpaid";

      setParts.push(`"paymentStatus"=$${draft.index++}`);
      values.push(nextStatus);
    }
  }

  /*
   * Which lines the money settled. Written by the register at the moment
   * a bill is collected; an item save never touches it, so adding lines or
   * raising a quantity afterwards leaves the earlier paid lines alone.
   */
  if (body.paidItems !== undefined) {
    const rawPaidItems = Array.isArray(body.paidItems) ? body.paidItems : [];
    const paidItems = rawPaidItems
      .map((entry) => ({
        key: String(entry?.key || "").trim().slice(0, 400),
        amount: Math.max(
          0,
          Math.round(Number(entry?.amount || 0) * 100) / 100,
        ),
      }))
      .filter((entry) => entry.key && entry.amount > 0)
      .slice(0, 200);

    setParts.push(`"paidItems"=$${draft.index++}::jsonb`);
    values.push(JSON.stringify(paidItems));
  }

  if (body.paymentType !== undefined) {
    const nextType = String(body.paymentType || "").trim();

    if (nextType !== (beforeSnapshot.paymentType || "")) {
      paymentChanged_fields.push("type");
    }

    setParts.push(`"paymentType"=$${draft.index++}`);
    values.push(nextType);
  }

  /* -------------------------------------------------------
     PAYMENT SOURCE - which pot settles this record
  ------------------------------------------------------- */

  if (body.paymentSource !== undefined) {
    const source = String(body.paymentSource || "")
      .trim()
      .toLowerCase();

    if (!PAYMENT_SOURCES.includes(source)) {
      return { error: "Invalid payment source", status: 400 };
    }

    const current = normalizePaymentSource(beforeSnapshot.paymentSource);

    /*
     * Moving money back before re-pointing the source. "wallet" →
     * "external" while a general draw is live would otherwise leave the
     * record claiming to be cash-paid with cash still debited from the
     * customer, so the change is refused and the return is asked for
     * explicitly instead.
     *
     * The membership portion is never returned here: it belongs to the
     * membership run, and only the completion unwind returns that.
     */
    const generalPortion = Math.max(
      0,
      Number(beforeSnapshot.walletApplied || 0) -
        Number(beforeSnapshot.membershipWalletPaid || 0),
    );

    /*
     * Adding external money on top of a live wallet draw is not a
     * re-labelling: the wallet money stays applied (and is still read from
     * `walletApplied`), while new cash / UPI / card rows settle the extra
     * lines. The guard above exists to stop the wallet money being hidden,
     * which cannot happen when the same request also records the external
     * collection. A source flip with no external rows still needs the wallet
     * returned first.
     */
    const addingExternalPayment =
      body.payments !== undefined &&
      Array.isArray(body.payments) &&
      body.payments.length > 0;

    if (
      current === "wallet" &&
      source !== "wallet" &&
      generalPortion > 0 &&
      !addingExternalPayment
    ) {
      return { error: "Return the wallet payment to this customer's balance before changing how this record is paid", status: 400 };
    }

    if (source !== current) {
      setParts.push(`"paymentSource"=$${draft.index++}`);
      values.push(source);

      paymentChanged_fields.push("source");
    }
  }

  if (body.paymentAmount !== undefined) {
    const amount = Number(body.paymentAmount);

    if (Number.isNaN(amount) || amount < 0) {
      return { error: "Invalid payment amount", status: 400 };
    }

    if (amount !== Number(beforeSnapshot.paymentAmount || 0)) {
      paymentChanged_fields.push("amount");
    }

    setParts.push(`"paymentAmount"=$${draft.index++}`);
    values.push(amount);
  }

  if (body.paymentStatus !== undefined) {
    const paymentStatus = String(body.paymentStatus || "unpaid")
      .trim()
      .toLowerCase();

    if (!["unpaid", "pending", "paid", "refunded"].includes(paymentStatus)) {
      return { error: "Invalid payment status", status: 400 };
    }

    if (paymentStatus !== String(beforeSnapshot.paymentStatus || "unpaid")) {
      paymentChanged_fields.push("status");
    }

    setParts.push(`"paymentStatus"=$${draft.index++}`);
    values.push(paymentStatus);
  }

  if (paymentChanged_fields.length) {
    events.push({
      eventType: "payment_changed",
      summary: `Payment updated (${paymentChanged_fields.join(", ")})`,
      detail: {
        paymentType: body.paymentType,
        paymentAmount: body.paymentAmount,
        paymentStatus: body.paymentStatus,
        paymentSource: body.paymentSource,
        payments: body.payments,
        before: {
          paymentType: beforeSnapshot.paymentType || "",
          paymentAmount: Number(beforeSnapshot.paymentAmount || 0),
          paymentStatus: beforeSnapshot.paymentStatus || "unpaid",
          paymentSource: normalizePaymentSource(beforeSnapshot.paymentSource),
          payments: beforeSnapshot.payments || [],
        },
      },
    });
  }

  return {};
}
