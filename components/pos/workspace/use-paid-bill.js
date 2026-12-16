"use client";

import { payableTotal } from "@/lib/payments/points-value";
import { getOrderBill } from "@/lib/payments/order-bill";
import { useMemo } from "react";
import { orderBalanceDue, orderPaidTotal, orderLinePaymentStates } from "@/lib/payments/order-payments";
import { cartLineFromOrderItem, firstImageUrl } from "@/components/pos/shared/pos-utils";
import { getOrderPaymentState } from "@/lib/payments/order-payment-state";
import { orderLineMatchKey } from "./helpers";

/* What has been collected and how the paid bill reads. */
export function usePaidBill({
  draft,
  cartDirty,
  pricing,
  isCompletedDraft,
  isCancelledDraft,
  cart,
  success,
  lastPaidBill,
  products,
  mobilePane,
}) {
  /*
   * A record opened in the register (held order recall, ?orderId= deep
   * link) can already have collected its full bill. A settled record must
   * not be charged a second time - so the charge button reads "Payment
   * charged" and the rail the bill was paid on is highlighted in the
   * payment strip instead of staying selectable.
   */
  const alreadyPaid = useMemo(() => {
    if (!draft?.id) return false;

    const total = Math.max(0, Number(draft?.total || 0));
    if (total <= 0.01) return false;

    return orderBalanceDue(draft) <= 0.01;
  }, [draft]);

  /*
   * What the record has already collected. A settled bill that takes new
   * lines only needs to collect the difference - the earlier collection is
   * not repeated. Measured with the same helper the server uses, so the
   * register's "new items" figure cannot drift from the balance it writes.
   */
  const paidAmount = useMemo(() => orderPaidTotal(draft), [draft]);

  /*
   * The added-lines charge. Meaningful when the saved record has already
   * collected some money and still owes for lines added afterwards; before
   * that the whole bill is collected as usual. When the cart has unsaved
   * changes the live quote previews the new total, otherwise the saved
   * record's total is authoritative (so a full member discount can never
   * masquerade as an extra charge). Clamped at zero so a removal (or a
   * rounding wobble) never shows a negative top-up.
   */
  const topUpDue = useMemo(() => {
    if (!draft?.id || paidAmount <= 0.01) return 0;

    const total = payableTotal({
      ...draft,
      total: cartDirty ? pricing.total : draft.total,
    });

    return Math.max(
      0,
      Math.round((total - paidAmount) * 100) / 100,
    );
  }, [draft, cartDirty, pricing.total, paidAmount]);

  /*
   * A bill that already holds money and still owes - the register collects
   * only the difference for the lines added after the earlier collection.
   */
  const topUpActive =
    !isCompletedDraft && topUpDue > 0.01 && paidAmount > 0.01;

  /*
   * How the money already collected maps onto the current ticket. A paid
   * record that takes new lines must keep the old lines marked paid and
   * show the newly added line as unpaid (or partial, when only some of it
   * was collected).
   *
   * A collection writes `paidItems` on the record: the lines that were
   * fully settled, and how much each carried. New lines and raised
   * quantities are simply not in that snapshot, so they stay unpaid /
   * partial even after the cart is saved. Records that predate the
   * snapshot (or were settled outside the register) fall back to splitting
   * the collected total against each line's saved amount first, then any
   * amount added since - which still stops an increase on one line from
   * stealing the paid badge from another.
   */
  const linePayments = useMemo(() => {
    if (isCancelledDraft || paidAmount <= 0.01 || !draft?.id || !cart.length) {
      return null;
    }

    const lineAmount = (line) =>
      Number(line.unitPrice || 0) * Number(line.qty || 0);

    const liveTotal = cartDirty ? pricing.total : Number(draft.total || 0);

    /*
     * Nothing is left owing on the current ticket, so every line is
     * covered. This also settles a bill that was collected outside the
     * register after the snapshot was last written.
     */
    if (liveTotal - paidAmount <= 0.01) {
      return new Map(
        cart.map((line) => {
          const amount = lineAmount(line);

          return [line.lineId, { status: "paid", due: amount, paid: amount }];
        }),
      );
    }

    if (Array.isArray(draft.paidItems)) {
      const settledByKey = new Map();

      for (const entry of draft.paidItems) {
        const key = String(entry?.key || "").trim();
        const amount = Number(entry?.amount || 0);

        if (!key || !(amount > 0)) continue;

        settledByKey.set(key, (settledByKey.get(key) || 0) + amount);
      }

      return new Map(
        cart.map((line) => {
          const amount = lineAmount(line);
          const key = orderLineMatchKey(line);
          const settled = key ? settledByKey.get(key) || 0 : 0;
          const paid = Math.min(amount, settled);

          if (key) settledByKey.set(key, settled - paid);

          const status =
            amount <= 0 || paid >= amount - 0.009
              ? "paid"
              : paid > 0.009
                ? "partial"
                : "unpaid";

          return [line.lineId, { status, due: amount, paid }];
        }),
      );
    }

    const savedByKey = new Map();

    for (const item of Array.isArray(draft.items) ? draft.items : []) {
      const key = orderLineMatchKey(item);
      if (!key) continue;

      const amount = Number(item.unitPrice || 0) * Number(item.qty || 0);
      savedByKey.set(key, (savedByKey.get(key) || 0) + amount);
    }

    return orderLinePaymentStates({
      lines: cart.map((line) => {
        const amount = lineAmount(line);
        const key = orderLineMatchKey(line);
        const saved = key ? savedByKey.get(key) || 0 : 0;
        const baselineAmount = Math.min(amount, saved);

        if (key) savedByKey.set(key, saved - baselineAmount);

        return {
          lineId: line.lineId,
          amount,
          baselineAmount,
        };
      }),
      total: payableTotal({ ...draft, total: liveTotal }),
      deliveryFee: cartDirty
        ? pricing.deliveryFee
        : Number(draft.deliveryFee || 0),
      paidAmount,
    });
  }, [
    isCancelledDraft,
    paidAmount,
    draft,
    cart,
    cartDirty,
    pricing,
  ]);

  /*
   * Paid order kept for the mobile menu's right-hand Bill action. A fresh
   * payment clears the cart but keeps `success`, while a paid order opened by
   * deep link keeps its lines in `draft`. Either way the menu can reopen the
   * payment/bill layout without going through the cart.
   */
  const paidBill = useMemo(() => {
    if (alreadyPaid && !isCancelledDraft && draft?.id) return draft;
    if (success) return success;
    return lastPaidBill;
  }, [alreadyPaid, isCancelledDraft, draft, success, lastPaidBill]);

  /*
   * Only a CLOSED (completed) record keeps the read-only paid bill view. A
   * paid-but-open order stays editable - collecting money does not close the
   * sale unless the configured status move actually did.
   */
  const showMobilePaidStrip = Boolean(
    paidBill &&
    (isCompletedDraft && !isCancelledDraft && draft?.id
      ? true
      : cart.length === 0),
  );

  /* Read-only lines/pricing for the paid bill's "View bill" action. */
  const paidCart = useMemo(() => {
    if (!Array.isArray(paidBill?.items)) return [];

    const lines = paidBill.items.map((item, index) =>
      cartLineFromOrderItem(item, index),
    );
    const productImageById = new Map(
      (products || []).map((product) => [product.id, firstImageUrl(product?.images)]),
    );

    for (const line of lines) {
      if (!line.image && line.productId) {
        line.image = productImageById.get(line.productId) || null;
      }
    }

    return lines;
  }, [paidBill, products]);

  const paidPricing = useMemo(() => {
    if (!paidBill) return pricing;

    return {
      ...pricing,
      subtotal: Number(paidBill.subtotal || 0),
      deliveryFee: Number(paidBill.deliveryFee || 0),
      membershipDiscount: Number(paidBill.membershipDiscount || 0),
      manualDiscount: Number(paidBill.manualDiscount || 0),
      taxAmount: Number(paidBill.taxAmount || 0),
      total: Number(paidBill.total || 0),
      settled: getOrderBill(paidBill).payments.filter((line) => line.key !== "paid"),
    };
  }, [paidBill, pricing]);

  const showingPaidBill = mobilePane === "cart" && showMobilePaidStrip;

  /*
   * THE payment-state judge - the same resolver the orders list and the
   * detail view read. A cancelled record's wording ("Payment refunded" vs
   * "Nothing to pay") is decided here once, so the register can never say
   * the opposite of the row it belongs to.
   */
  const draftPaymentStateKey = useMemo(
    () => getOrderPaymentState(draft).key,
    [draft],
  );

  const chargedMode = useMemo(() => {
    if (!alreadyPaid) return null;

    const rails = ["cash", "upi", "card", "wallet", "membership"];
    const payments = Array.isArray(draft?.payments) ? draft.payments : [];

    /*
     * A single recorded payment names the rail this bill settled with -
     * it beats any paymentType echo from an older write.
     */
    if (payments.length === 1) {
      const method = String(payments[0]?.method || "")
        .trim()
        .toLowerCase();

      if (rails.includes(method)) return method;
    }

    // Split bills crossed multiple rails; there is no single one to mark.
    if (payments.length > 1) return null;

    const type = String(draft?.paymentType || "")
      .trim()
      .toLowerCase();

    if (type.includes("upi")) return "upi";
    if (type.includes("card")) return "card";
    if (type.includes("membership")) return "membership";
    if (type.includes("wallet")) return "wallet";
    if (type.includes("cash")) return "cash";

    return null;
  }, [alreadyPaid, draft]);

  return {
    alreadyPaid,
    paidAmount,
    topUpDue,
    topUpActive,
    linePayments,
    paidBill,
    showMobilePaidStrip,
    paidCart,
    paidPricing,
    showingPaidBill,
    draftPaymentStateKey,
    chargedMode,
  };
}
