/*
 * Everything a status change sets off: loyalty, membership credit, invoice,
 * stock, coupons, refunds, reset and cancellation.
 */
import {
  getLoyaltySettings,
  computePointsEarned,
  adjustCustomerPoints,
  applyWalletTransaction,
  syncCustomerMembershipTier,
  tenantHasWallet,
} from "@/lib/growth/wallet";
import { createInvoiceForOrder, cancelInvoiceForOrder } from "@/lib/orders/invoices";
import {
  deductStockForOrder,
  syncProductStockForOrder,
  restoreStockForOrder,
} from "@/lib/orders/inventory";
import { recordMembershipUsage, reverseMembershipUsage, membershipPayableForOrder } from "@/lib/growth/membership";
import { normalizeOrderItems } from "@/lib/orders/order-items";
import { processCouponRewardForOrder, clawbackRedeemerBonus } from "@/lib/growth/coupons";
import { amountStillOwed } from "@/lib/payments/points-value";
import { drawsMembershipAtCompletion } from "@/lib/payments/payment-source";
import { orderBalanceDue } from "@/lib/payments/order-payments";

export async function runStatusEffects({ db, user, body, orderId, before, hardResetRequested, draft }) {
  const membershipRunId = before.membershipId || null;
  const { events } = draft;

  /* =========================================================
     WALLET / LOYALTY SIDE EFFECTS ON STATUS TRANSITIONS
  ========================================================= */

  const prevStatus = before.status;

  const nextStatus = body.status;

  const statusChanged =
    body.status !== undefined &&
    String(body.status).toLowerCase() !== String(prevStatus).toLowerCase();

  const normalizedNext = String(nextStatus || "").toLowerCase();

  const wasCompleted = String(prevStatus).toLowerCase() === "completed";

  const nowCompleted = normalizedNext === "completed";

  const nowCancelled = normalizedNext === "cancelled";

  /*
   * A reset has to unwind even when the status does not MOVE.
   *
   * The usual reset is completed → pending, which moves. But the commonest
   * mistake on this screen is a payment taken and then found to be wrong -
   * the wallet draw commits server-side the moment it is pressed, while the
   * completion that follows it is a separate save. Resetting in that gap asks
   * for "pending → pending", which is not a transition, so every reversal
   * below would be skipped and the money would stay gone while the screen
   * said the record was untouched.
   *
   * Gated on money actually being out, so an ordinary reset of a record
   * nobody paid for doesn't try to unwind anything.
   */
  const resetUnwindsMoney =
    hardResetRequested && Number(before.walletApplied || 0) > 0;

  if (statusChanged || resetUnwindsMoney) {
    /*
     * Completion effects run when an order BECOMES completed.
     *
     * This used to be gated on `isTerminalNow && !wasTerminal`, which
     * made completed → cancelled a silent no-op: both states counted as
     * terminal, so a completed order that was later cancelled had its
     * wallet payment, membership draw and points neither reversed nor
     * clawed. The membership credit is now settled on entry to
     * completed and unwound on leaving it, so each transition is
     * handled explicitly instead of being inferred from "terminality".
     */
    if (nowCompleted && !wasCompleted) {
      const customerId = before.customerId;

      const hasWallet = customerId
        ? await tenantHasWallet(user.tenantId)
        : false;

      if (normalizedNext === "completed" && customerId && hasWallet) {
        /*
         * Award loyalty points (rate = points per ₹100 of total).
         */
        const loyalty = await getLoyaltySettings(user.tenantId);

        const earned = computePointsEarned(before.total, loyalty.pointsRate, loyalty.minOrderToEarn);

        if (earned > 0) {
          const result = await adjustCustomerPoints(
            user.tenantId,
            customerId,
            earned,
          );

          if (result.ok) {
            await db.query(
              `
                UPDATE orders
                SET "pointsEarned" = $1
                WHERE id = $2
              `,
              [earned, orderId],
            );
          }
        }

        /*
         * Lifetime spend grows by the full order total.
         */
        await db.query(
          `
            UPDATE customers
            SET "lifetimeSpend" = "lifetimeSpend" + $1
            WHERE id = $2 AND "tenantId" = $3
          `,
          [Number(before.total || 0), customerId, user.tenantId],
        );

        await syncCustomerMembershipTier(user.tenantId, customerId);
      }
    }

    /*
     * INVOICES - tracked separately from wallet refunds.
     *
     * Completed → issue (idempotent; re-activates a previously
     * cancelled invoice if the order was re-completed).
     * Cancelled → mark the invoice cancelled (runs on ANY entry into
     * cancelled, including completed → cancelled, since a cancelled
     * order must not keep a live invoice).
     */
    if (normalizedNext === "completed") {
      /*
       * MEMBERSHIP - settle the member's credit on completion, not at
       * creation, so a pending order never eats into the allowance.
       *
       * The DISCOUNT was computed and stored at creation
       * (membershipDiscount / membershipId) and already reduced the
       * stored total, so the bill on this order is
       *
       *   finalPayable = total − membershipDiscount
       *
       * and the DISCOUNT is not what the member's wallet pays. The
       * membership allowance covers only what is still owed on it
       * (amountStillOwed: after points, wallet and cash already taken),
       * capped by whatever is left of the run. The amount actually drawn is written back to the order as
       * membershipWalletPaid and folded into walletApplied, so the bill
       * and the "Paid from membership wallet" line agree.
       *
       * Idempotent: a usage row already recorded for this orderId
       * (e.g. created before deferral, or a PATCH race) is skipped.
       * Best-effort - never blocks completion.
       *
       * paymentSource decides only whether MONEY is drawn: a record set to
       * "wallet" or "external" must not have its allowance consumed. The use
       * itself is recorded either way, or visit and per-item limits would
       * never count a member who pays cash or online.
       */
      if (
        before.membershipId &&
        Number(before.membershipDiscount || 0) > 0
      ) {
        try {
          const { rows: existingUsageRows } = await db.query(
            `
              SELECT id
              FROM membership_usages
              WHERE "tenantId" = $1 AND "orderId" = $2
              LIMIT 1
            `,
            [user.tenantId, orderId],
          );

          if (!existingUsageRows[0]) {
            /*
             * Read fresh: money collected in this same request is not on
             * `before`, and must not be taken from the member again.
             */
            const { rows: currentRows } = await db.query(
              `
                SELECT total, discount, "pointsRedeemed", "walletApplied",
                       subtotal, "membershipId", "membershipDiscount", "membershipEligibleAmount",
                       "paymentAmount", "paymentStatus", "paymentSource"
                FROM orders
                WHERE id = $1 AND "tenantId" = $2
              `,
              [orderId, user.tenantId],
            );
            const current = currentRows[0] || before;

            const settlement = await recordMembershipUsage({
              tenantId: user.tenantId,
              membershipId: before.membershipId,
              customerId: before.customerId,
              planId: before.membershipPlanId || null,
              orderId,
              type: before.mode === "booking" ? "booking" : "order",
              itemsUsed: normalizeOrderItems(before.items).map((item) => ({
                productId: String(item.productId || item.id || ""),
                name: item.name || "",
                qty: item.qty,
                /*
                 * Read from the NORMALIZED line: a booking stored before
                 * the booking route wrote canonical lines carries
                 * `price`, not `unitPrice`, and this used to record the
                 * member's usage as ₹0 against a ₹499 service.
                 */
                amount: item.unitPrice * item.qty,
              })),
              discountAmount: Number(before.membershipDiscount || 0),
              walletUsed: 0,
              totalAmount: Number(before.total || 0),
              drawCap: drawsMembershipAtCompletion(current.paymentSource)
                ? await membershipPayableForOrder(current, amountStillOwed(current))
                : 0,
            });

            const drawn = Math.max(0, Number(settlement?.balanceDraw || 0));

            if (drawn > 0) {
              /*
               * walletApplied is the running total the bill reduces
               * against, so a general-wallet payment made at checkout
               * stays in it and the credit draw goes on top.
               * membershipWalletPaid records just this draw, which is
               * what lets the refund route the credit back to the
               * membership instead of to the general wallet.
               */
              await db.query(
                `
                  UPDATE orders
                  SET
                    "walletApplied" = "walletApplied" + $2,
                    "membershipWalletPaid" = $2
                  WHERE id = $1 AND "tenantId" = $3
                `,
                [orderId, drawn, user.tenantId],
              );
            }
          }
        } catch (membershipError) {
          console.error(
            "Membership usage recording failed on completion:",
            membershipError,
          );
        }
      }

      /*
       * Re-completing an order that had been cancelled: the earlier
       * refund was already processed, so clear the flag. Without this
       * the settle/return cycle below would refund once and then never
       * again on the next cancellation.
       */
      if (before.refundProcessed) {
        await db.query(
          `
            UPDATE orders
            SET "refundProcessed" = false
            WHERE id = $1 AND "tenantId" = $2
          `,
          [orderId, user.tenantId],
        );
      }

      try {
        await createInvoiceForOrder(user.tenantId, orderId);
      } catch (invoiceError) {
        console.error("Invoice creation failed:", invoiceError);
      }

      /*
       * INVENTORY - deduct stock for order items linked to an
       * inventory item (best-effort; never blocks completion).
       */
      try {
        await deductStockForOrder(user.tenantId, orderId, before.items);
      } catch (stockError) {
        console.error("Stock deduction failed:", stockError);
      }

      /*
       * COMPLETION SETTLES THE BILL.
       *
       * Marking a record completed is its own statement that the sale is
       * done, so whatever still owes on it is taken as collected at the
       * counter - the record reads paid and its due reads zero. Left alone,
       * flipping the status charged nothing and the screen kept showing an
       * outstanding amount on a record that was already closed out.
       *
       * Runs AFTER the membership draw so a settled member bill (draw
       * already covered the total) is untouched: outstanding re-reads the
       * row fresh here, catching the draw that just landed in the database.
       * A short allowance leaves the remainder collected externally, exactly
       * how a member paying cash for the rest would read.
       */
      try {
        const { rows: settledRows } = await db.query(
          `
            SELECT
              "paymentStatus",
              "paymentAmount",
              "walletApplied",
              "paymentSource",
              "pointsRedeemed",
              discount,
              total
            FROM orders
            WHERE id = $1 AND "tenantId" = $2
          `,
          [orderId, user.tenantId],
        );

        const settledNow = settledRows[0];

        if (settledNow) {
          const due = orderBalanceDue(settledNow);

          if (due > 0.005) {
            await db.query(
              `
                UPDATE orders
                SET
                  "paymentAmount" = $1,
                  "paymentStatus" = 'paid',
                  "paymentSource" = 'external'
                WHERE id = $2 AND "tenantId" = $3
              `,
              [
                Number(settledNow.paymentAmount || 0) + due,
                orderId,
                user.tenantId,
              ],
            );

            events.push({
              eventType: "payment_changed",
              summary: `Bill collected on completion (₹${Number(
                due.toFixed(2),
              )})`,
              detail: {
                amount: due,
                status: "paid",
                reason: "completed",
              },
            });
          }
        }
      } catch (settleError) {
        console.error("Completion settle failed:", settleError);
      }

      /*
       * COUPON REWARDS - when this completing order/booking is the
       * redeemer customer's first qualifying one, credit both sides of
       * the coupon into their customer wallets.
       *
       * Best-effort like invoice and inventory: a wallet write must never
       * stop an order completing. The payout is idempotent and keyed off
       * the order row, so re-completing retries only what is still owed.
       *
       * Bookings are order rows with a booking mode, so this one hook
       * covers orders and bookings together.
       *
       * Runs AFTER the bill is settled above: a program that requires payment
       * has to see the order as paid, or a counter sale never qualifies.
       */
      try {
        await processCouponRewardForOrder(user.tenantId, orderId);
      } catch (couponError) {
        console.error("Coupon reward failed:", couponError);
      }
    }

    /*
     * INVOICE + INVENTORY - undone on EVERY exit from completed, not just
     * on the way to cancelled.
     *
     * These two used to hang off `nowCancelled` alone, so a completed order
     * reset back to pending kept a live invoice and left its stock deducted:
     * the record said "nothing has happened yet" while the invoice said money
     * was owed and the shelf said the goods were gone. A reset has to put
     * those back too, or the record is only superficially pending.
     *
     * `nowCancelled` only, once - a completed → cancelled transition is
     * both, and the helpers are idempotent but the log noise is not worth it.
     */
    if (nowCancelled || wasCompleted) {
      try {
        await cancelInvoiceForOrder(user.tenantId, orderId);
      } catch (invoiceError) {
        console.error("Invoice cancellation failed:", invoiceError);
      }

      /*
       * INVENTORY - put 'sale' stock back (idempotent; safe on any exit).
       */
      try {
        await restoreStockForOrder(user.tenantId, orderId);
      } catch (stockError) {
        console.error("Stock restore failed:", stockError);
      }
    }

    /* Product stock follows the status, including a cancelled order reopened. */
    if (statusChanged) {
      try {
        await syncProductStockForOrder(user.tenantId, orderId);
      } catch (stockError) {
        console.error("Product stock update failed:", stockError);
      }
    }

    /*
     * REFUNDS / REVERSALS - return everything the order took.
     *
     * Runs on ANY exit from completed (including → cancelled, and
     * → pending) as well as on cancelling an order that never
     * completed, so each case unwinds exactly once:
     *
     *   completed → completed   nothing (statusChanged is false)
     *   → completed             settle above, and clear refundProcessed
     *   completed → anything    unwind here
     *   anything → cancelled    unwind here
     *
     * Two pots, which must not be confused:
     *
     *   general wallet - debited at checkout. Refunded here as
     *     walletApplied − membershipWalletPaid.
     *   membership allowance - drawn at completion. reverseMembershipUsage
     *     returns it to the run and unwinds the run's counters;
     *     membershipWalletPaid is the amount it drew.
     *
     * Refunding the membership draw into the general wallet would hand
     * the customer spendable cash the membership never funded, so this
     * split is not cosmetic.
     *
     * Guarded by "refundProcessed" so toggling in and out of a state
     * never double-refunds. Best-effort - never blocks the status change.
     */
    if (
      (nowCancelled || wasCompleted || resetUnwindsMoney) &&
      !before.refundProcessed
    ) {
      try {
        const cancelCustomerId = before.customerId;

        const cancelHasWallet = cancelCustomerId
          ? await tenantHasWallet(user.tenantId)
          : false;

        const membershipDraw = Math.max(
          0,
          Number(before.membershipWalletPaid || 0),
        );

        const generalWalletPaid = Math.max(
          0,
          Number(before.walletApplied || 0) - membershipDraw,
        );

        if (generalWalletPaid > 0 && cancelHasWallet) {
          await applyWalletTransaction({
            tenantId: user.tenantId,
            customerId: cancelCustomerId,
            type: "credit",
            amount: generalWalletPaid,
            reason: hardResetRequested
              ? "Refund - record reset"
              : "Refund - order cancelled",
            orderId,
            membershipId: before.membershipId || null,
            createdBy: user.userId || null,
          });
        }

        if (membershipRunId) {
          await reverseMembershipUsage(user.tenantId, orderId);
        }

        /*
         * LIFETIME SPEND - given back with everything else.
         *
         * Completion grows `customers.lifetimeSpend` by the full total, and
         * that number is not a running total of what the customer still
         * holds: it feeds `resolveMembershipTier`, so a reset that left it
         * inflated would keep the customer at a tier their real spend no
         * longer earns - permanently, and invisibly.
         *
         * `pointsEarned > 0` is the evidence that this completion actually
         * ran the growth, and the same `refundProcessed` guard covers the
         * case, so the two cannot drift apart.
         */
        if (
          cancelHasWallet &&
          Number(before.pointsEarned || 0) > 0 &&
          Number(before.total || 0) > 0
        ) {
          await db.query(
            `
              UPDATE customers
              SET "lifetimeSpend" = GREATEST(0, "lifetimeSpend" - $1)
              WHERE id = $2 AND "tenantId" = $3
            `,
            [Number(before.total || 0), cancelCustomerId, user.tenantId],
          );

          await syncCustomerMembershipTier(user.tenantId, cancelCustomerId);
        }

        /*
         * Clear the recorded draw: a later re-completion settles fresh,
         * and a second exit from completed has nothing left to return.
         * walletApplied keeps the general-wallet figure on its own once
         * the membership portion has been given back.
         */
        if (membershipDraw > 0) {
          await db.query(
            `
              UPDATE orders
              SET
                "membershipWalletPaid" = 0,
                "walletApplied" = GREATEST(0, "walletApplied" - $2)
              WHERE id = $1 AND "tenantId" = $3
            `,
            [orderId, membershipDraw, user.tenantId],
          );
        }

        if (Number(before.pointsRedeemed || 0) > 0 && cancelHasWallet) {
          await adjustCustomerPoints(
            user.tenantId,
            cancelCustomerId,
            Number(before.pointsRedeemed),
          );
        }

        if (Number(before.pointsEarned || 0) > 0 && cancelHasWallet) {
          await adjustCustomerPoints(
            user.tenantId,
            cancelCustomerId,
            -Number(before.pointsEarned),
          );
        }

        await db.query(
          `
            UPDATE orders
            SET "refundProcessed" = true
            WHERE id = $1
          `,
          [orderId],
        );
      } catch (refundError) {
        console.error("Order cancel refund effects failed:", refundError);
      }
    }

    /*
     * A RESET goes further than a cancellation: it puts the record back to
     * an open status, so nothing on it may still say a payment happened.
     * Cancelling deliberately KEEPS `walletApplied` - the record is a record
     * of a sale that was taken and given back, and the credit is visible on
     * the wallet ledger. An open record cannot be read that way: with
     * `walletApplied` left in place the bill still totals zero, the client
     * immediately marks it completed again, and completing it a second time
     * draws the membership credit AGAIN against a usage row that was just
     * deleted. The record re-settles itself the moment it is re-opened, and
     * the customer is charged twice for one order.
     *
     * `refundProcessed` goes back to false as well: the record is open, so
     * if it is paid off again and reset again, that second reset must be
     * able to unwind too.
     *
     * Deliberately NOT inline with the refund block above: that one is
     * guarded by `!before.refundProcessed`, and a record already refunded
     * once (cancelled, then re-opened, still unpaid) would skip the block
     * and keep its stale "paid" money columns forever - the screen said
     * pending while the payment said settled.
     */
    if (hardResetRequested) {
      await db.query(
        `
          UPDATE orders
          SET
            "walletApplied" = 0,
            "membershipWalletPaid" = 0,
            "pointsEarned" = 0,
            "pointsRedeemed" = 0,
            "refundProcessed" = false,
            "paymentAmount" = 0,
            "paymentStatus" = 'unpaid',
            "paidItems" = NULL
          WHERE id = $1 AND "tenantId" = $2
        `,
        [orderId, user.tenantId],
      );
    }

    /*
     * CANCELLATION UNCHARGES THE BILL.
     *
     * The wallet pots above were refunded into the wallet; the externally
     * recorded figure is money the counter holds, and the collected amount
     * column shall not stay on the record saying "the customer owes nothing
     * and the sale carried 240 rupees that never came back" without any
     * statement about what happened to it. So an entry into cancelled reads
     * as a RETURN of what the record took, and the columns change:
     *
     *   status     -> refunded
     *   amount       -> 0 (the money went back)
     *
     * Every screen then reads the cancelled record as Refunded, the same
     * way a completed record reads Paid - the status ITSELF carrying the
     * payment statement, instead of leaving stale collected figures
     * under a record that no longer stands.
     */
    if (
      nowCancelled &&
      String(prevStatus).toLowerCase() !== "cancelled" &&
      Number(before.paymentAmount || 0) > 0
    ) {
      await db.query(
        `
          UPDATE orders
          SET
            "paymentAmount" = 0,
            "paymentStatus" = 'refunded',
            "paidItems" = NULL
          WHERE id = $1 AND "tenantId" = $2
        `,
        [orderId, user.tenantId],
      );

      events.push({
        eventType: "payment_changed",
        summary: `Bill returned on cancellation (₹${Number(before.paymentAmount).toFixed(2)})`,
        detail: {
          amount: Number(before.paymentAmount),
          status: "refunded",
          reason: "cancelled",
        },
      });
    }

    /*
     * COUPON BONUS CLAWBACK
     *
     * The redeemer customer is credited their bonus the moment a code binds,
     * which is what lets them spend it on this very order. If the order is
     * cancelled that bonus has to go back, or every signup is worth a free
     * bonus to the tenant.
     *
     * Deliberately a separate block from the refund above, and NOT gated on
     * "refundProcessed". Two reasons:
     *
     *   - it has its own idempotency (`redeemerClawbackedAt`), so it must not
     *     inherit a flag that belongs to a different movement. An order that
     *     completed, refunded, was re-completed and then cancelled would skip
     *     the whole refund block, and the bonus would survive.
     *
     *   - the rules in evaluateClawback decide whether this cancellation
     *     actually matters. A coupon that already qualified keeps its
     *     bonus even if an unrelated later order is cancelled.
     *
     * Best-effort, like every other effect here: a failed clawback is logged
     * and must not block the status change the tenant actually asked for.
     */
    if (nowCancelled || wasCompleted) {
      try {
        const clawbackCustomerId = before.customerId;

        if (clawbackCustomerId) {
          await clawbackRedeemerBonus({
            tenantId: user.tenantId,
            customerId: clawbackCustomerId,
            orderId,
          });
        }
      } catch (clawbackError) {
        console.error("Coupon clawback failed:", clawbackError);
      }
    }
  }

  return { statusChanged };
}
