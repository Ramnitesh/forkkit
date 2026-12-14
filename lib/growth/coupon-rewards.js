/*
 * What a coupon pays and takes back: qualifying, crediting, clawback
 * and counting the bonus as spent.
 */
import { getDb, ensureSchema } from "../core/mongodb.js";
import { applyWalletTransaction } from "./wallet.js";
import { creditRedeemerBonus } from "./coupon-bonus.js";
import {
  REDEEMER_CLAWBACK_REASON,
  COUPON_WALLET_REASON,
  evaluateClawback,
  evaluateQualification,
  shouldRestoreClawedBackBonus,
} from "./coupon-rules.js";
import { getProgram } from "./coupon-program.js";
import { mapCouponRow } from "./coupon-queries.js";

/**
 * Flip a pending coupon to 'qualified' if this order satisfies the
 * program's rules, and snapshot which order did it.
 *
 * Returns the updated coupon, or null when nothing applied. Null is the
 * normal case for the overwhelming majority of orders - this runs on every
 * completion - so it stays cheap and never throws for a business that
 * simply has no coupon program.
 */
export async function evaluateCouponForOrder({ tenantId, orderId }) {
  if (!tenantId || !orderId) return null;

  await ensureSchema();

  const db = getDb();

  const { rows: orderRows } = await db.query(
    `
      SELECT id, "customerId", mode, total, discount, "paymentStatus", "paymentAmount",
             "walletApplied", "membershipWalletPaid"
      FROM orders
      WHERE id = $1
        AND "tenantId" = $2
      LIMIT 1
    `,
    [orderId, tenantId],
  );

  const order = orderRows[0];
  if (!order?.customerId) return null;

  const program = await getProgram(tenantId);
  if (!program) return null;

  /* Only touch coupons still waiting, so a re-completed order is a
     no-op rather than an error. */
  const { rows: couponRows } = await db.query(
    `
      SELECT *
      FROM customer_coupons
      WHERE "tenantId" = $1
        AND "redeemerCustomerId" = $2
        AND status = 'pending'
      LIMIT 1
    `,
    [tenantId, order.customerId],
  );

  const coupon = couponRows[0];
  if (!coupon) return null;

  const verdict = evaluateQualification({ program, coupon, order });
  if (!verdict.ok) return null;

  const nowIso = new Date().toISOString();

  /* The status guard in the WHERE is the lock: two concurrent
     completions cannot both move the row out of 'pending'. */
  const { rows: updated } = await db.query(
    `
      UPDATE customer_coupons
      SET status = 'qualified',
          "qualifyingOrderId" = $3,
          "qualifyingOrderType" = $4,
          "qualifyingOrderTotal" = $5,
          "qualifiedAt" = $6,
          "updatedAt" = $6
      WHERE id = $1
        AND "tenantId" = $2
        AND status = 'pending'
      RETURNING *
    `,
    [coupon.id, tenantId, order.id, verdict.kind, verdict.total, nowIso],
  );

  if (!updated[0]) return null;

  return mapCouponRow(updated[0]);
}

/**
 * Pay the sharer for a qualified coupon.
 *
 * Only the sharer: the redeemer customer's bonus was already credited at
 * bind time (see `bindCoupon`), because it has to exist before the order
 * they are about to place. This still handles that side defensively, so a
 * coupon whose bonus was clawed back and then qualified gets it restored -
 * but it will not pay a second time for one that already landed.
 *
 * Each side is claimed with its own conditional UPDATE before the wallet
 * write. The claim lands first inside a transaction so a crash between
 * the two leaves the un-credited side claimable and the credited side
 * settled - never the other way round.
 */
export async function creditCouponRewards(tenantId, couponId) {
  if (!tenantId || !couponId) return null;

  await ensureSchema();

  const db = getDb();
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `
        SELECT *
        FROM customer_coupons
        WHERE id = $1
          AND "tenantId" = $2
        LIMIT 1
        FOR UPDATE
      `,
      [couponId, tenantId],
    );

    const coupon = rows[0];
    if (!coupon || coupon.status !== "qualified") {
      await client.query("ROLLBACK");
      return null;
    }

    const nowIso = new Date().toISOString();
    const results = { sharer: false, redeemer: false };

    /* Sharer first - it is the promise the program makes. */
    if (!coupon.sharerCreditedAt && coupon.sharerCustomerId) {
      const amount = Number(coupon.sharerRewardAmount || 0);

      if (amount > 0) {
        const { rows: claimed } = await client.query(
          `
            UPDATE customer_coupons
            SET "sharerCreditedAt" = $3, "updatedAt" = $3
            WHERE id = $1
              AND "tenantId" = $2
              AND "sharerCreditedAt" IS NULL
            RETURNING id
          `,
          [couponId, tenantId, nowIso],
        );

        if (claimed[0]) {
          const credit = await applyWalletTransaction({
            tenantId,
            customerId: coupon.sharerCustomerId,
            type: "credit",
            amount,
            reason: COUPON_WALLET_REASON,
            orderId: coupon.qualifyingOrderId || null,
            db: client,
          });

          if (!credit.ok) throw new Error(credit.error || "Sharer credit failed");
          results.sharer = true;
        }
      }
    }

    /*
     * The redeemer customer's bonus normally landed at bind time, so this is
     * only the restore path: it was credited, then clawed back when an order
     * was cancelled, and the customer has now gone on to qualify properly.
     * Without it they would lose the reward for a coupon that worked.
     */
    if (
      shouldRestoreClawedBackBonus(coupon) &&
      Number(coupon.redeemerRewardAmount || 0) > 0
    ) {
      const restored = await creditRedeemerBonus({
        tenantId,
        couponId,
        customerId: coupon.redeemerCustomerId,
        db: client,
      });

      results.redeemer = Boolean(restored.credited);
    }

    /* 'credited' once both claimable sides are done. A coupon with a
       zero reward on one side still reaches 'credited' because that side
       had nothing to claim. */
    const { rows: finalRows } = await client.query(
      `
        SELECT * FROM customer_coupons WHERE id = $1 AND "tenantId" = $2
      `,
      [couponId, tenantId],
    );

    const final = finalRows[0];

    const sharerDone =
      Number(final.sharerRewardAmount || 0) <= 0 || Boolean(final.sharerCreditedAt);
    const redeemerDone =
      Number(final.redeemerRewardAmount || 0) <= 0 || Boolean(final.redeemerCreditedAt);

    if (sharerDone && redeemerDone) {
      await client.query(
        `
          UPDATE customer_coupons
          SET status = 'credited', "updatedAt" = $3
          WHERE id = $1 AND "tenantId" = $2 AND status = 'qualified'
        `,
        [couponId, tenantId, nowIso],
      );
    }

    await client.query("COMMIT");

    return {
      ok: true,
      couponId,
      credited: results,
      sharerAmount: Number(final.sharerRewardAmount || 0),
      redeemerAmount: Number(final.redeemerRewardAmount || 0),
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/**
 * The single entry point the order-completion hook calls.
 *
 * Qualifies the coupon, then pays it. Deliberately does not consult the
 * feature catalog: see the note at the top of lib/growth/coupons.js about feature
 * expiry not confiscating earned rewards.
 */
export async function processCouponRewardForOrder(tenantId, orderId) {
  const coupon = await evaluateCouponForOrder({ tenantId, orderId });
  if (!coupon) return null;

  return creditCouponRewards(tenantId, coupon.id);
}

/**
 * Reverse the redeemer customer's bonus because an order was cancelled.
 *
 * Called from the order cancel/refund hook. The rules live in
 * `evaluateClawback`; this only carries them out.
 *
 * Two design points worth not undoing:
 *
 * - The debit may take the balance negative (`allowNegative`). The bonus was
 *   spendable, so the customer may already have used it on something else by
 *   the time the order is cancelled. Refusing the debit would leave the bonus
 *   in the wallet, which is precisely the loss this exists to prevent. A
 *   negative balance needs no special handling downstream: normal debits keep
 *   their `walletBalance >= amount` guard, so wallet payment fails until the
 *   customer earns it back.
 *
 * - `redeemerClawbackedAt` is the idempotency key and is never cleared. The
 *   clawback also clears `redeemerCreditedAt`, so the row goes back to
 *   describing "no bonus in the wallet" and a later qualification can restore
 *   it through the same credit path as a fresh bind. The audit trail is the
 *   wallet ledger, which keeps all three movements.
 *
 * Returns { ok, reversed, amount, reason? } or { ok: false, error }.
 */
export async function clawbackRedeemerBonus({ tenantId, customerId, orderId = null }) {
  if (!tenantId || !customerId) {
    return { ok: false, error: "Missing customer" };
  }

  await ensureSchema();

  const db = getDb();
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `
        SELECT *
        FROM customer_coupons
        WHERE "tenantId" = $1
          AND "redeemerCustomerId" = $2
        LIMIT 1
        FOR UPDATE
      `,
      [tenantId, customerId],
    );

    const coupon = rows[0];

    const verdict = evaluateClawback({ coupon });

    if (!verdict.ok) {
      await client.query("ROLLBACK");

      return { ok: true, reversed: false, reason: verdict.reason };
    }

    /* Claim the reversal first. If two cancels race, only one gets a row
       back and only one debits.

       `redeemerCreditedAt` is cleared here as well as stamped, so the row
       goes back to describing "no bonus in the wallet" - which is what makes
       a later qualification restore it through the ordinary credit path.
       `redeemerClawbackedAt` is the half that is kept: it is never cleared,
       so this block cannot run twice. */
    const { rows: claimed } = await client.query(
      `
        UPDATE customer_coupons
        SET "redeemerCreditedAt" = NULL,
            "redeemerClawbackedAt" = $3,
            "redeemerApplied" = 0,
            "updatedAt" = $3
        WHERE id = $1
          AND "tenantId" = $2
          AND "redeemerClawbackedAt" IS NULL
          AND "redeemerCreditedAt" IS NOT NULL
        RETURNING id, "redeemerClawbackedAt"
      `,
      [coupon.id, tenantId, new Date().toISOString()],
    );

    if (!claimed[0]) {
      await client.query("ROLLBACK");

      return { ok: true, reversed: false, reason: "already_clawed_back" };
    }

    const debit = await applyWalletTransaction({
      tenantId,
      customerId,
      type: "debit",
      amount: verdict.amount,
      reason: REDEEMER_CLAWBACK_REASON,
      orderId,
      allowNegative: true,
      db: client,
    });

    if (!debit.ok) {
      /* Give the claim back so a retry can try again - a failed debit that
         kept the stamp would strand the reversal permanently, and one that
         left `redeemerCreditedAt` cleared would make the next attempt read
         the bonus as never having been paid. Both are restored from the
         row the FOR UPDATE above already loaded. */
      await client.query(
        `
          UPDATE customer_coupons
          SET "redeemerCreditedAt" = $3,
              "redeemerClawbackedAt" = NULL,
              "redeemerApplied" = $6,
              "updatedAt" = $4
          WHERE id = $1 AND "tenantId" = $2 AND "redeemerClawbackedAt" = $5
        `,
        [
          coupon.id,
          tenantId,
          coupon.redeemerCreditedAt,
          new Date().toISOString(),
          claimed[0].redeemerClawbackedAt,
          Number(coupon.redeemerApplied || 0),
        ],
      );

      await client.query("ROLLBACK");

      return { ok: false, error: debit.error || "Clawback failed" };
    }

    await client.query("COMMIT");

    return {
      ok: true,
      reversed: true,
      amount: verdict.amount,
      couponId: coupon.id,
      balance: debit.balance,
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});

    throw error;
  } finally {
    client.release();
  }
}

/**
 * Record that part of the coupon bonus was drawn on an order or booking.
 *
 * Called by checkout and booking immediately after the wallet debit, so the
 * bonus stops being offered once it has been used. Capped at the reward so a
 * double call can never push `redeemerApplied` past what was actually
 * granted, and a no-op once the clawback has cleared the credit.
 *
 * This is bookkeeping, not money movement - the wallet ledger is
 * authoritative for the balance. It is therefore deliberately not allowed to
 * throw: a failure here leaves the bonus looking slightly more available
 * than it is, which the balance clamp downstream still catches, whereas
 * failing the customer's order over a counter would not be acceptable.
 */
export async function applyRedeemerBonusToOrder({ tenantId, couponId, amount, db = null }) {
  if (!tenantId || !couponId) return false;

  const value = Number(amount || 0);

  if (!(value > 0)) return false;

  try {
    const exec = db || getDb();

    const { rows } = await exec.query(
      `
        UPDATE customer_coupons
        SET "redeemerApplied" = LEAST(
              "redeemerRewardAmount",
              "redeemerApplied" + $3
            ),
            "updatedAt" = $4
        WHERE id = $1
          AND "tenantId" = $2
          AND "redeemerCreditedAt" IS NOT NULL
        RETURNING "redeemerApplied"
      `,
      [couponId, tenantId, value, new Date().toISOString()],
    );

    return Boolean(rows[0]);
  } catch (error) {
    console.error("Coupon bonus accounting failed:", error);

    return false;
  }
}
