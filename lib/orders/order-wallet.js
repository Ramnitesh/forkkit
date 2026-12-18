import {
  applyWalletTransaction,
  getCustomerWalletBalance,
  tenantHasWallet,
} from "../growth/wallet";
import { drawsMembershipAtCompletion } from "../payments/payment-source";
import { amountStillOwed, payableTotal } from "../payments/points-value.js";
import { membershipPayableForOrder, recordMembershipUsage } from "../growth/membership";
import { normalizeOrderItems } from "./order-items";

/**
 * Draw from, or return to, a customer's stored money against one order.
 *
 * `pot` names which balance is being moved: "wallet" is the customer's
 * general spendable wallet (the default, and the only pot a return can
 * touch), "membership" is the unspent allowance on their membership run.
 * They are separate pots with separate caps, separate books and separate
 * unwind paths, so the pot is a parameter rather than a second function -
 * the transaction, the optimistic-concurrency guard and the shape of the
 * result are identical for both.
 *
 * `walletApplied` is monotonic - it only ever grows by a draw. The cancel
 * path in the orders route credits `walletApplied - membershipWalletPaid`
 * back, so a directly editable field would let the recorded amount drift
 * below what was actually taken and the customer would be under-refunded.
 * Lowering it is the separate `walletReturn` path, which cannot reach the
 * membership portion.
 *
 * The wallet movement and the order update share one transaction, and the
 * order UPDATE is guarded on the walletApplied value the caller read.
 * applyWalletTransaction's own balance guard is not sufficient alone: two
 * concurrent draws would both pass it, and a debit that never reaches the
 * order is money the customer does not get back on cancel.
 *
 * The membership draw is held to the same bar, which is why the credit
 * draw, the usage row and the run's counters are all handed the caller's
 * transaction client rather than the pool: a credit committed on its own
 * connection while this order's UPDATE rolls back is a member's allowance
 * spent on a bill nobody paid.
 *
 * `before` is the caller's pre-update snapshot of the order and must carry
 * total, walletApplied, membershipWalletPaid, paymentSource, mode, items,
 * membershipId, membershipPlanId, membershipDiscount and membershipAllowance
 * (the run's unspent credit, used to reserve the part of the bill the
 * membership draw will cover).
 *
 * Returns the amount ACTUALLY moved, which can be less than requested when
 * the bill or the returnable portion is smaller. Callers must display the
 * real figure rather than the requested one, or a capped draw leaves the
 * bill looking wrong with no explanation.
 */
export async function moveOrderWallet({
  db,
  orderId,
  tenantId,
  customerId,
  userId,
  before,
  type,
  amount,
  pot = "wallet",
  allowOverdraft = false,
}) {
  const value = Number(amount);

  if (!Number.isFinite(value) || value <= 0) {
    return { ok: false, error: "Invalid wallet amount", status: 400 };
  }

  if (!customerId) {
    return {
      ok: false,
      error: "Link a customer to this record before moving wallet balance",
      status: 400,
    };
  }

  const currentApplied = Math.max(0, Number(before.walletApplied || 0));

  /*
   * MEMBERSHIP POT.
   *
   * Handled before the wallet grace check below, which is a question about
   * the wallet feature: membership credit is governed by the membership
   * module, so a tenant who never bought the wallet can still settle a bill
   * from a run they did buy. Putting this behind that check would refuse a
   * payment the tenant is entitled to make.
   */
  if (pot === "membership") {
    if (type !== "debit") {
      return {
        ok: false,
        error:
          "Membership credit is returned by cancelling or reopening the record, not by a wallet return",
        status: 400,
      };
    }

    return moveMembershipCredit({
      db,
      orderId,
      tenantId,
      customerId,
      before,
      requested: value,
      currentApplied,
      allowOverdraft,
    });
  }

  /*
   * General wallet from here down - the membership pot returned above.
   *
   * Grace period.
   *
   * A tenant that lets the wallet feature lapse may still settle money the
   * customer already owns - a debit against an existing balance is allowed
   * without the feature, so outstanding bills can be closed out rather than
   * stranded. Crediting stays gated: putting NEW money into a wallet the
   * tenant isn't paying for is the thing the feature is sold for, and it
   * would be free balance with no way to stop it.
   *
   * `applyWalletTransaction` re-checks the balance inside the caller's
   * transaction, so the check below is about explaining the refusal, not
   * about preventing an overdraft.
   */
  if (!(await tenantHasWallet(tenantId))) {
    /*
     * Only a debit can be served without the feature, and only when there
     * is a real balance behind it. Checking the balance rather than the
     * amount means the figure is confirmed authoritatively by the
     * transaction later - this only decides whether to try.
     */
    const spendable =
      type === "debit"
        ? await getCustomerWalletBalance({ db, tenantId, customerId })
        : 0;

    if (type !== "debit" || !(spendable > 0)) {
      return {
        ok: false,
        error:
          type === "debit"
            ? "This customer has no wallet balance to take from, and the wallet is not enabled for your plan"
            : "Wallet is not enabled for your plan",
        status: 400,
      };
    }
  }

  const membershipDraw = Math.max(0, Number(before.membershipWalletPaid || 0));

  let moved;

  if (type === "debit") {
    /*
     * `total` is already net of the membership discount - it is reduced
     * when the record is created - so it is the whole bill. Capping at
     * the outstanding balance mirrors the "Amount to be paid" figure the
     * detail view renders, and stops a large balance being pulled onto a
     * small bill.
     *
     * When the record is set to settle from its membership allowance, the
     * credit that will be drawn at completion is reserved first. Without
     * this, staff could take the general balance for the whole bill and
     * then the membership draw would land on top and overpay the order
     * against both pots.
     */
    const membershipAllowance = Math.max(0, Number(before.membershipAllowance || 0));
    const membershipReserved =
      drawsMembershipAtCompletion(before.paymentSource) && membershipAllowance > 0
        ? Math.min(
            before.membershipId
              ? await membershipPayableForOrder(before, payableTotal(before))
              : payableTotal(before),
            membershipAllowance,
          )
        : 0;

    const cap = Math.max(
      0,
      payableTotal(before) - currentApplied - membershipReserved,
    );

    moved = Math.min(value, cap);

    if (moved <= 0) {
      /*
       * A member whose allowance is about to cover this whole bill.
       *
       * Written to name the CAUSE and the one thing that clears it, never to
       * tell the owner what to pick. The old wording did the latter - "switch
       * the payment method to Customer wallet" - and because the server cannot
       * see which method the owner has selected in a form it has never been
       * sent, that sentence was equally wrong in the two states that reach it:
       * on a record whose saved method is membership it is correct advice, and
       * on the very next save, when the method HAS been switched and the
       * stored value has not caught up, it tells someone already standing on
       * Customer wallet to switch to Customer wallet.
       *
       * So it states the block instead. "Save the record" is the one action
       * that resolves it, and it resolves it whether or not the owner has
       * already made the pick.
       */
      return {
        ok: false,
        error: membershipReserved
          ? `₹${Math.round(membershipReserved).toLocaleString("en-IN")} of this bill is reserved for membership credit because that is the record's saved payment method. Save the record with the method you want, then take from the wallet.`
          : "Nothing is left to pay on this record from the wallet",
        status: 400,
      };
    }
  } else {
    /*
     * Only the general portion is returnable. The membership draw has to
     * go back to the membership run, not into spendable balance.
     */
    const cap = Math.max(0, currentApplied - membershipDraw);

    moved = Math.min(value, cap);

    if (moved <= 0) {
      return {
        ok: false,
        error: "There is no general wallet payment to return on this record",
        status: 400,
      };
    }
  }

  const signed = type === "debit" ? moved : -moved;

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const txn = await applyWalletTransaction({
      tenantId,
      customerId,
      type,
      amount: moved,
      reason:
        type === "debit" ? "Order payment (staff)" : "Wallet returned (staff)",
      orderId,
      createdBy: userId || null,
      db: client,
    });

    if (!txn.ok) {
      await client.query("ROLLBACK");

      return {
        ok: false,
        error: txn.error || "Wallet transaction failed",
        status: 400,
      };
    }

    const { rows: movedRows } = await client.query(
      `
        UPDATE orders
        SET "walletApplied" = "walletApplied" + $2::double precision
        WHERE id = $1
          AND "tenantId" = $3
          AND "walletApplied" = $4::double precision
        RETURNING "walletApplied"
      `,
      [orderId, signed, tenantId, currentApplied],
    );

    if (!movedRows[0]) {
      await client.query("ROLLBACK");

      return {
        ok: false,
        error:
          "This record changed while you were working on it - reload and try again",
        status: 409,
      };
    }

    await client.query("COMMIT");

    return {
      ok: true,
      type,
      pot: "wallet",
      moved,
      clamped: moved !== value,
      balanceAfter: txn.balance,
      walletApplied: Number(movedRows[0].walletApplied),
    };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});

    throw e;
  } finally {
    client.release();
  }
}

/**
 * Draw membership credit against one order - the same shape as the general
 * wallet path above, against a different pot.
 *
 * Everything that touches money or the run's books is handed `client`, the
 * transaction the order UPDATE runs in, so a failure at any step leaves the
 * member's allowance exactly as it was. `recordMembershipUsage` draws the
 * credit, writes the usage row and advances usesCount / discountSaved /
 * walletUsed / totalSpend / itemUses in one call, which is also what keeps
 * the completion-time draw from firing a second time for this order: it
 * skips orders that already have a usage row.
 *
 * That row is also the idempotency guard. Refusing when one exists is what
 * stops a second press of the button from drawing credit again AND
 * double-counting the run's per-item and per-use limits.
 */
async function moveMembershipCredit({
  db,
  orderId,
  tenantId,
  customerId,
  before,
  requested,
  currentApplied,
  allowOverdraft = false,
}) {
  const membershipId = before.membershipId || null;

  if (!membershipId) {
    return {
      ok: false,
      error:
        "This record is not on a membership, so there is no credit to draw from it",
      status: 400,
    };
  }

  /*
   * `total` is already net of the membership discount, so it is the whole
   * bill. The cap is what is still OUTSTANDING, not the bill - a general
   * wallet draw may already have settled part of it, and credit must never
   * be taken for money the customer has already paid.
   *
   * No membership reservation is subtracted here: that reserve exists to
   * stop the general wallet competing with this draw, and this IS the draw.
   */
  const outstanding = amountStillOwed({ ...before, walletApplied: currentApplied });

  if (outstanding <= 0) {
    return {
      ok: false,
      error: "Nothing is left to pay on this record",
      status: 400,
    };
  }

  const { rows: usageRows } = await db.query(
    `
      SELECT id
      FROM membership_usages
      WHERE "tenantId" = $1 AND "orderId" = $2
      LIMIT 1
    `,
    [tenantId, orderId],
  );

  if (usageRows[0]) {
    return {
      ok: false,
      error:
        "This record's membership credit has already been settled against it",
      status: 400,
    };
  }

  /* Only what the plan covers on this bill can be paid from the membership. */
  const payable = await membershipPayableForOrder(before, outstanding);

  if (payable <= 0) {
    return {
      ok: false,
      error: "The membership plan doesn't cover anything left to pay on this record",
      status: 400,
    };
  }

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const settlement = await recordMembershipUsage({
      tenantId,
      membershipId,
      customerId,
      planId: before.membershipPlanId || null,
      orderId,
      type: before.mode === "booking" ? "booking" : "order",
      /*
       * Normalized: `before.items` is what is STORED, and a booking
       * written before the booking route stored canonical lines carries
       * `price` rather than `unitPrice` - read raw, the member's usage
       * was recorded as ₹0 against a ₹499 service. See lib/orders/order-items.js.
       */
      itemsUsed: normalizeOrderItems(before.items).map((item) => ({
        productId: String(item.productId || item.id || ""),
        name: item.name || "",
        qty: item.qty,
        amount: item.unitPrice * item.qty,
      })),
      /*
       * The discount is recorded in full because it was already granted on
       * the printed bill; only the draw is capped at what is outstanding.
       * Coupling the two would under-report lifetime spend on a bill that
       * was part general wallet, part membership credit.
       */
      discountAmount: Number(before.membershipDiscount || 0),
      walletUsed: 0,
      totalAmount: Number(before.total || 0),
      drawCap: Math.min(requested, payable),
      allowOverdraft,
      client,
    });

    const moved = Math.max(0, Number(settlement?.balanceDraw || 0));

    if (moved <= 0) {
      await client.query("ROLLBACK");

      return {
        ok: false,
        error:
          "This membership has no credit left to draw - the record can still be settled from another method",
        status: 400,
      };
    }

    /*
     * `membershipWalletPaid` is set, not incremented: it is the membership
     * SLICE of walletApplied, and this is the only path that writes it
     * outside completion. The cancel route splits walletApplied on exactly
     * this figure to decide which pot gets the money back.
     *
     * Guarded on walletApplied for the same reason as the general draw.
     */
    const { rows: movedRows } = await client.query(
      `
        UPDATE orders
        SET
          "walletApplied" = "walletApplied" + $2::double precision,
          "membershipWalletPaid" = $2::double precision
        WHERE id = $1
          AND "tenantId" = $3
          AND "walletApplied" = $4::double precision
        RETURNING "walletApplied"
      `,
      [orderId, moved, tenantId, currentApplied],
    );

    if (!movedRows[0]) {
      await client.query("ROLLBACK");

      return {
        ok: false,
        error:
          "This record changed while you were working on it - reload and try again",
        status: 409,
      };
    }

    await client.query("COMMIT");

    return {
      ok: true,
      type: "debit",
      pot: "membership",
      moved,
      clamped: moved !== requested,
      balanceAfter: null,
      membershipWalletPaid: moved,
      walletApplied: Number(movedRows[0].walletApplied),
    };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});

    throw e;
  } finally {
    client.release();
  }
}
