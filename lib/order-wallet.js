import {
  applyWalletTransaction,
  getCustomerWalletBalance,
  tenantHasWallet,
} from "./wallet";
import { drawsMembershipAtCompletion } from "./payment-source";

/**
 * Draw from, or return to, a customer's stored wallet against one order.
 *
 * `walletApplied` is monotonic — it only ever grows by a draw. The cancel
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
 * `before` is the caller's pre-update snapshot of the order and must carry
 * total, walletApplied, membershipWalletPaid, paymentSource and
 * membershipAllowance (the run's unspent credit, used to reserve the part
 * of the bill the membership draw will cover).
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

  /*
   * Grace period.
   *
   * A tenant that lets the wallet feature lapse may still settle money the
   * customer already owns — a debit against an existing balance is allowed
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
     * transaction later — this only decides whether to try.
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

  const currentApplied = Math.max(0, Number(before.walletApplied || 0));
  const membershipDraw = Math.max(0, Number(before.membershipWalletPaid || 0));

  let moved;

  if (type === "debit") {
    /*
     * `total` is already net of the membership discount — it is reduced
     * when the record is created — so it is the whole bill. Capping at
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
    const membershipReserved = drawsMembershipAtCompletion(
      before.paymentSource,
    )
      ? Math.min(
          Number(before.total || 0),
          Math.max(0, Number(before.membershipAllowance || 0)),
        )
      : 0;

    const cap = Math.max(
      0,
      Number(before.total || 0) - currentApplied - membershipReserved,
    );

    moved = Math.min(value, cap);

    if (moved <= 0) {
      /*
       * The likeliest cause by far is a member whose allowance is about
       * to cover this whole bill, so say that rather than leaving staff
       * guessing — the fix is to record a different payment method.
       */
      return {
        ok: false,
        error:
          membershipReserved > 0
            ? "This bill is already covered by membership credit — switch the payment method to Customer wallet to take from the balance instead"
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
          "This record changed while you were working on it — reload and try again",
        status: 409,
      };
    }

    await client.query("COMMIT");

    return {
      ok: true,
      type,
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
