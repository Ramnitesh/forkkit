"use client";

import { amountStillOwed, payableTotal, pointsValueOf } from "@/lib/payments/points-value";
import { membershipPayable } from "@/lib/growth/membership-balance";
import { useCallback } from "react";
import { toast } from "sonner";
import { orderPaidTotal, orderBalanceDue } from "@/lib/payments/order-payments";
import { previousDuesFor } from "@/lib/pos/customer-dues";
import { inr } from "@/components/pos/shared/pos-utils";
import { resolveStatusOnPayment } from "@/lib/pos/pos-settings";
import { updateOrder } from "@/lib/pos/api";
import { kickCashDrawer, printInvoiceById } from "@/lib/pos/print";
import { hasSavedPrinter } from "@/lib/printing/printer-transport";
import { orderEditSnapshot, cartSnapshot } from "./helpers";

/* Taking payment. */
export function useCharge({
  cart,
  charging,
  busy,
  draft,
  paymentMode,
  splitPayments,
  cartDirty,
  ensureDraft,
  pricing,
  tender,
  membership,
  walletInfo,
  setCharging,
  posConfig,
  mode,
  statusConfig,
  statusKind,
  tenant,
  customer,
  setCustomer,
  saveGeneration,
  draftRef,
  setDraft,
  setAssignedStaffId,
  setStatusNote,
  setPendingStatus,
  markSavedEditSnapshot,
  editFieldsRef,
  markSavedCartSnapshot,
  cartRef,
  setSuccess,
  setLastPaidBill,
  setSuccessOpen,
  reloadHeld,
  alreadyPaid,
  isCancelledDraft,
  setPaymentMode,
  setSplitOpen,
}) {
  const handleCharge = useCallback(async ({ restMethod = null } = {}) => {
    if (!cart.length || charging || busy) return;

    /*
     * A bill that has already collected money can still take NEW items.
     * Rather than refusing the charge (or re-collecting the old amount),
     * the register keeps the lines that were already paid as they are and
     * collects only the difference for the lines added afterwards - whether
     * those lines are still in the cart or were already saved on their own.
     * Completed records keep their own balance-collection flow below.
     */
    const draftStatusForCharge = String(draft?.status || "")
      .trim()
      .toLowerCase();

    const topUp =
      Boolean(draft?.id) &&
      draftStatusForCharge !== "completed" &&
      draftStatusForCharge !== "cancelled" &&
      orderPaidTotal(draft) > 0.01;

    /*
     * A cancelled order's bill was returned - charging it again would be
     * charging for a sale that never stands. The cart shows "Payment
     * refunded" and this keeps Ctrl+Enter from bypassing it.
     */
    if (
      String(draft?.status || "")
        .trim()
        .toLowerCase() === "cancelled" &&
      draft?.id
    ) {
      toast.error("Payment refunded - this order was cancelled");
      return;
    }

    /*
     * An order opened from the list may already be completed. Completion
     * and settlement are independent: a record can reach `completed`
     * before the counter collects the money, and its invoice is still
     * payable. Those records can be charged here - the server accepts the
     * payment-only write - but a completed bill that has already
     * collected its total (or a cancelled one) must not be charged again.
     *
     * "Already collected" is measured, not assumed: an order completed
     * with a wallet draw has `walletApplied` set and owes nothing, while
     * a merely completed one still owes the full total. The register has
     * no way to show a balance left over after a part payment, so those
     * are redirected to the reset flow rather than charging the full total
     * a second time.
     */
    const draftStatus = String(draft?.status || "").toLowerCase();
    const collectingOnCompleted = draftStatus === "completed";

    if (draftStatus === "cancelled") {
      toast.error("This order was cancelled and cannot be charged");
      return;
    }

    if (collectingOnCompleted) {
      const due = orderBalanceDue(draft);
      const collected = Math.max(0, payableTotal(draft) - due);

      if (due <= 0.01) {
        toast.error("This order is already settled and cannot be charged");
        return;
      }

      if (collected > 0.01) {
        toast.error(
          "This order already has part of its payment recorded. Reset it from the Orders screen if the balance still needs to be collected.",
        );
        return;
      }

      /*
       * Membership credit is drawn when the record completes, so it is
       * gone by the time we are here; a wallet draw is refused by the
       * server on a settled record. Only the external rails can settle a
       * completed bill.
       */
      if (
        ["membership", "wallet"].includes(paymentMode) ||
        splitPayments.some((payment) =>
          ["membership", "wallet"].includes(String(payment.method || "")),
        )
      ) {
        toast.error(
          "This order is already completed. Collect the balance with cash, UPI or card.",
        );
        return;
      }
    }

    /*
     * A top-up persists the added lines first: the server then owns the new
     * total, and the balance still owing on that saved record is exactly the
     * value of the new lines. Doing it here (rather than folding items into
     * the payment write) keeps the charge request to money only. When the
     * cart is already saved there is nothing to write - charge the saved
     * record's remaining balance as it stands.
     */
    let topUpOrder = null;

    if (topUp) {
      if (cartDirty) {
        try {
          topUpOrder = await ensureDraft({ tokenize: true });
        } catch (error) {
          toast.error(error.message || "Could not save the added items");
          return;
        }
      } else {
        topUpOrder = draft;
      }
    }

    const topUpPaidBefore = topUp ? orderPaidTotal(topUpOrder) : 0;

    /*
     * The figure this charge has to cover. A completed record's stored total
     * is final (its items are locked), and it is the number the server will
     * measure the payment rows against - so use it rather than the live
     * cart quote, which can lag or omit the stored membership discount. A
     * top-up covers only the balance left on the freshly saved record.
     */
    /* Redeemed points already settle part of a storefront bill. */
    const points = pointsValueOf(draft);
    const baseTotal = topUp
      ? Number(topUpOrder?.total || 0) - topUpPaidBefore
      : collectingOnCompleted
        ? Number(draft?.total || 0)
        : pricing.total;
    const chargeTotal = Math.max(0, Math.round((baseTotal - points) * 100) / 100);

    if (topUp && chargeTotal <= 0.01) {
      toast.info("Nothing to charge - the existing items are already paid");
      return;
    }

    const freeOrder = chargeTotal <= 0;

    /*
     * Membership and wallet are stored pots, not external rails. They settle
     * the bill by drawing from the customer's balance - the server records
     * that through `walletDraw` + `walletPot`, not through a `payments` row.
     * Writing them as payment rows is why the rail never reached the business
     * side: "wallet" is not an external method (the save was rejected), and a
     * "membership" row marked the bill paid without touching the member's
     * credit. Only cash / UPI / card / other use the rows below.
     */
    const drawsFromPot =
      !collectingOnCompleted &&
      splitPayments.length === 0 &&
      ["membership", "wallet"].includes(paymentMode);

    /* The customer's earlier outstanding rides on a fresh bill's collection. */
    const dues = previousDuesFor({
      customer,
      paymentMode,
      blocked: topUp || collectingOnCompleted || freeOrder,
    });
    const payable = Math.round((chargeTotal + dues) * 100) / 100;

    /*
     * A pot draw increases `walletApplied`, and the business side reads a
     * record with wallet money as pot-paid. That is right when the earlier
     * collection also came from a pot, but a record already settled in cash
     * would lose its external figure once the source flips to the wallet.
     * In that one case the new lines must be collected on an external rail.
     */
    if (
      topUp &&
      drawsFromPot &&
      Math.max(0, Number(topUpOrder?.paymentAmount || 0)) > 0.01
    ) {
      toast.error(
        "The new items must be paid with cash, UPI or card - this bill was settled on an external method",
      );
      return;
    }

    let payments = drawsFromPot
      ? []
      : splitPayments.length > 0
        ? splitPayments
        : freeOrder
          ? []
          : [
              {
                method: paymentMode,
                amount: payable,
                ...(paymentMode === "cash"
                  ? {
                      tendered: Number(tender || payable),
                      change: Math.max(0, Number(tender || 0) - payable),
                    }
                  : {}),
              },
            ];

    if (!drawsFromPot) {
      const allocated = payments.reduce(
        (sum, payment) => sum + Number(payment.amount || 0),
        0,
      );

      if (Math.abs(allocated - payable) > 0.01) {
        toast.error("Payments do not add up to the total");
        return;
      }

      if (
        payments.some((payment) => payment.method === "membership") &&
        splitPayments.length > 0
      ) {
        toast.error("Membership cannot be mixed into a split payment");
        return;
      }

      if (
        paymentMode === "cash" &&
        splitPayments.length === 0 &&
        tender !== "" &&
        Number(tender) + 0.01 < payable
      ) {
        toast.error("Cash received is less than the total");
        return;
      }
    }

    if (
      drawsFromPot &&
      paymentMode === "wallet" &&
      Number(walletInfo?.balance || 0) + 0.01 < chargeTotal
    ) {
      toast.error("Wallet balance is not enough for this bill");
      return;
    }

    /*
     * A top-up extends the payment history rather than replacing it. The
     * server measures `payments` against the whole bill minus wallet money,
     * so a bill settled earlier in cash needs its earlier rows repeated
     * here; a bill settled from a pot needs only the new external rows.
     */
    if (topUp && !drawsFromPot) {
      const walletCovered = Math.max(
        0,
        Number(topUpOrder?.walletApplied || 0),
      );
      const existingRows = Array.isArray(topUpOrder?.payments)
        ? topUpOrder.payments
        : [];
      const existingRowTotal = existingRows.reduce(
        (sum, payment) => sum + Number(payment?.amount || 0),
        0,
      );
      const alreadyExternal =
        Math.round(
          (Number(topUpOrder?.total || 0) - walletCovered - chargeTotal) * 100,
        ) / 100;

      if (alreadyExternal > 0.01) {
        const missingRows = Math.max(0, alreadyExternal - existingRowTotal);
        const priorType = String(topUpOrder?.paymentType || "").toLowerCase();
        const priorRows =
          missingRows > 0.01
            ? [
                {
                  method: ["cash", "upi", "card", "other"].includes(priorType)
                    ? priorType
                    : "other",
                  amount: Math.round(missingRows * 100) / 100,
                },
                ...existingRows,
              ]
            : existingRows;

        payments = [...priorRows, ...payments];
      }
    }

    setCharging(true);

    try {
      /*
       * A completed record is read-only apart from the payment fields, so
       * `ensureDraft`'s item write would be refused. Its stored items and
       * total are already final - charge against that snapshot. A top-up
       * already saved its lines above, so reuse that record.
       */
      const order = topUp
        ? topUpOrder
        : collectingOnCompleted
          ? draft
          : await ensureDraft({ tokenize: true });
      const serverTotal = Number(order.total ?? chargeTotal);

      /*
       * A pot settlement draws against the server's total, not the stale
       * quote; `moveOrderWallet` caps the draw at what is still outstanding.
       */
      const potDraw = drawsFromPot && serverTotal > 0;

      /*
       * Top-ups already measured the charge against the saved record, and a
       * completed record's total is final, so only a fresh save can move the
       * figure under this check.
       */
      if (!topUp && !collectingOnCompleted && Math.abs(serverTotal - chargeTotal) > 0.01) {
        if (splitPayments.length > 0) {
          toast.error(
            `The order total changed to ${inr(serverTotal)}. Review the split payment.`,
          );
          return;
        }

        if (drawsFromPot) {
          if (
            paymentMode === "wallet" &&
            Number(walletInfo?.balance || 0) + 0.01 < serverTotal
          ) {
            toast.error(
              `Wallet balance is not enough for the updated bill of ${inr(serverTotal)}`,
            );
            return;
          }
        } else {
          if (
            paymentMode === "cash" &&
            tender !== "" &&
            Number(tender) + 0.01 < serverTotal + dues
          ) {
            toast.error(
              `Cash received is less than the updated total of ${inr(serverTotal + dues)}`,
            );
            return;
          }

          payments =
            serverTotal <= 0
              ? []
              : [
                  {
                    method: paymentMode,
                    amount: serverTotal + dues,
                    ...(paymentMode === "cash"
                      ? {
                          tendered: Number(tender || serverTotal + dues),
                          change: Math.max(
                            0,
                            Number(tender || 0) - (serverTotal + dues),
                          ),
                        }
                      : {}),
                  },
                ];
        }
      }

      /*
       * Membership credit pays only what the plan covers on this bill and only
       * as much as is left on it. The rest is collected on a second method, in
       * a second write once the draw has landed.
       */
      let potAmount = serverTotal;
      let restAmount = 0;
      let overdraw = false;

      if (potDraw && paymentMode === "membership") {
        const owed = amountStillOwed(order);

        const planPays = membershipPayable({
          owed,
          subtotal: order.subtotal,
          eligibleAmount: order.membershipEligibleAmount,
          discount: order.membershipDiscount,
          restricted: Boolean(membership?.coveredProductIds),
        });

        /*
         * Opt-in overdraft: the owner chose to put the shortfall on the
         * membership. Only when the plan covers the whole bill and the run is
         * the customer's own - the server refuses it otherwise.
         */
        overdraw =
          restMethod === "membership" &&
          !membership?.isShared &&
          planPays >= owed - 0.01;

        potAmount = overdraw
          ? planPays
          : Math.min(planPays, Number(membership?.remaining || 0));
        restAmount = Math.round((owed - potAmount) * 100) / 100;

        if (potAmount <= 0) {
          toast.error("The membership can't pay for anything on this bill. Choose another method.");
          return;
        }

        if (restAmount > 0.01 && (!restMethod || restMethod === "membership")) {
          toast.error(`Choose how to collect the remaining ${inr(restAmount)}, then press Charge`);
          return;
        }
      }

      const externalPaid = payments
        .filter(
          (payment) =>
            payment.method !== "membership" && payment.method !== "outstanding",
        )
        .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);

      /*
       * Payment and fulfilment stay independent unless the owner opted into a
       * status move under Settings -> "Order status on payment collection".
       * The resolved rule is the ONLY status change a charge may make; a
       * "keep" setting (or a target that no longer applies) must leave the
       * order on its current step instead of silently completing it.
       */
      const statusRule = resolveStatusOnPayment({
        statusOnPayment: posConfig.statusOnPayment,
        mode: order?.mode || draft?.mode || mode,
        currentStatus: order?.status || draft?.status,
        statusConfig,
        kind: statusKind,
      });

      if (statusRule.skipped === "delivery-only") {
        toast.info(
          "Payment collected. The selected status only applies to delivery orders.",
        );
      }

      const paymentWrite = potDraw
        ? {
            /*
             * The draw is the whole payment record for a stored pot: the
             * server moves the money, folds it into walletApplied /
             * membershipWalletPaid, derives the paid status and keeps the
             * rail in `paymentSource` so the business side reads it back as
             * Wallet / Membership instead of a generic "Paid".
             */
            walletDraw: potAmount,
            walletPot: paymentMode,
            ...(overdraw ? { membershipOverdraw: true } : {}),
            paymentSource: paymentMode,
            paymentType: paymentMode,
            ...(paymentMode === "membership" && membership
              ? { membershipId: membership.id, applyMembership: true }
              : {}),
          }
        : {
            payments,
            ...(dues > 0 ? { duesCollected: dues } : {}),
            paymentType: splitPayments.length > 0 ? "split" : paymentMode,
            paymentAmount: Math.round(externalPaid * 100) / 100,
            paymentStatus: "paid",
            paymentSource:
              paymentMode === "membership" && splitPayments.length === 0
                ? "membership"
                : "external",
          };

      let paidUpdate;

      if (potDraw) {
        /*
         * A draw and a status move cannot share one request: the server
         * settles the wallet against the pre-update snapshot, so the money
         * is collected first and the status (if the owner configured a move)
         * is applied to the now-settled record in a second write.
         */
        const drawUpdate = await updateOrder(order.id, paymentWrite);

        if (restAmount > 0.01) {
          paidUpdate = await updateOrder(order.id, {
            payments: [{ method: restMethod, amount: restAmount }],
            paymentType: "split",
            paymentAmount: restAmount,
            paymentStatus: "paid",
            paymentSource: "external",
            ...(statusRule.status ? { status: statusRule.status } : {}),
          });
        } else paidUpdate = statusRule.status
          ? {
              ...drawUpdate,
              order:
                (await updateOrder(order.id, { status: statusRule.status }))
                  .order ||
                drawUpdate.order ||
                order,
            }
          : drawUpdate;
      } else {
        if (statusRule.status) {
          paymentWrite.status = statusRule.status;
        }

        paidUpdate = await updateOrder(order.id, paymentWrite);
      }

      const paidOrder = paidUpdate.order || order;
      const successOrder = {
        ...paidOrder,
        tenantSlug: paidOrder?.tenantSlug || tenant?.slug || null,
        customer: {
          ...(order?.customer || {}),
          ...(paidOrder?.customer || {}),
          name:
            paidOrder?.customer?.name ||
            order?.customer?.name ||
            customer?.name ||
            "Walk-in",
          phone:
            paidOrder?.customer?.phone ||
            order?.customer?.phone ||
            customer?.phone ||
            null,
        },
      };

      /*
       * Keep the paid record on screen instead of resetting the register:
       * the header must show this order id with the status the payment save
       * produced, and the cart/pricing/customer details must still describe
       * that same bill. Only the unsaved editing state is cleared.
       */
      saveGeneration.current += 1;
      draftRef.current = paidOrder;
      setDraft(paidOrder);
      setAssignedStaffId(paidOrder.assignedStaffId || "");
      setStatusNote(paidOrder.trackingNote || "");
      setPendingStatus(String(paidOrder.status || ""));
      markSavedEditSnapshot(orderEditSnapshot(editFieldsRef.current));
      markSavedCartSnapshot(cartSnapshot(cartRef.current));
      setSuccess(successOrder);
      setLastPaidBill(successOrder);
      setSuccessOpen(true);

      /* The customer's outstanding moved with this bill; show the new figure. */
      if (
        customer?.id &&
        (dues > 0 || payments.some((payment) => payment.method === "outstanding"))
      ) {
        const settledOnAccount = payments
          .filter((payment) => payment.method === "outstanding")
          .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
        const owedBefore = Number(customer.outstandingAmount || 0);

        setCustomer((previous) =>
          previous?.id === customer.id
            ? {
                ...previous,
                outstandingAmount:
                  Math.round(Math.max(0, owedBefore - dues + settledOnAccount) * 100) / 100,
              }
            : previous,
        );
      }

      if (restMethod === "cash" && restAmount > 0.01 || payments.some((payment) => payment.method === "cash")) {
        kickCashDrawer().catch(() => {});
      }

      reloadHeld();

      if (hasSavedPrinter() && successOrder.invoiceId) {
        printInvoiceById(successOrder.invoiceId).catch(() => {});
      }
    } catch (error) {
      toast.error(error.message);
    } finally {
      setCharging(false);
    }
  }, [
    cart.length,
    cartDirty,
    charging,
    busy,
    alreadyPaid,
    isCancelledDraft,
    splitPayments,
    paymentMode,
    pricing.total,
    tender,
    membership?.id,
    membership?.remaining,
    membership?.coveredProductIds,
    walletInfo?.balance,
    draft,
    draft?.status,
    customer,
    setCustomer,
    mode,
    statusConfig,
    statusKind,
    posConfig.statusOnPayment,
    ensureDraft,
    markSavedEditSnapshot,
    markSavedCartSnapshot,
    reloadHeld,
  ]);

  const handleOpenSplit = useCallback(() => {
    if (paymentMode === "membership") setPaymentMode("cash");
    setSplitOpen(true);
  }, [paymentMode]);

  return { handleCharge, handleOpenSplit };
}
