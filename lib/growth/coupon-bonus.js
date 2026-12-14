import { getDb } from "../core/mongodb.js";
import { applyWalletTransaction } from "./wallet.js";
import { REDEEMER_BONUS_REASON } from "./coupon-rules.js";
import { inTransaction } from "../core/transaction.mjs";

/**
 * Put the redeemer customer's bonus into their wallet, exactly once.
 *
 * Shared by bind time and by the restore-after-clawback path, so both write
 * the same ledger reason and both are guarded the same way.
 *
 * The claim keys on `redeemerCreditedAt IS NULL` alone. The clawback clears
 * that column, so a clawed-back coupon becomes claimable again and this
 * same function restores it - no second write path to keep in step. It
 * cannot be reached twice for one bonus: bind calls it immediately after
 * inserting a brand-new row, and the restore path only runs for a coupon
 * whose status is already 'qualified'.
 *
 * The claim and the wallet write are saved together: if either fails, the
 * coupon is not left saying the bonus was paid.
 */
export function creditRedeemerBonus({ tenantId, couponId, customerId, db = null }) {
  return inTransaction(db || getDb(), (exec) =>
    claimAndCredit(exec, { tenantId, couponId, customerId }),
  );
}

async function claimAndCredit(exec, { tenantId, couponId, customerId }) {
  /*
   * `redeemerApplied` resets here rather than in the clawback, so this one
   * statement covers both a fresh bind and a restoration: whichever path
   * makes the money available again also makes all of it available. Leaving
   * the old total behind would restore a bonus that reads as already spent.
   */
  const { rows: claimed } = await exec.query(
    `
      UPDATE customer_coupons
      SET "redeemerCreditedAt" = $3,
          "redeemerApplied" = 0,
          "updatedAt" = $3
      WHERE id = $1
        AND "tenantId" = $2
        AND "redeemerCreditedAt" IS NULL
      RETURNING "redeemerRewardAmount", "redeemerCreditedAt"
    `,
    [couponId, tenantId, new Date().toISOString()],
  );

  if (!claimed[0]) return { credited: false };

  const amount = Number(claimed[0].redeemerRewardAmount || 0);

  if (!(amount > 0)) return { credited: false };

  const credit = await applyWalletTransaction({
    tenantId,
    customerId,
    type: "credit",
    amount,
    reason: REDEEMER_BONUS_REASON,
    db: exec,
  });

  if (!credit.ok) {
    /* Release the claim so a retry can try again, rather than leaving the
       bonus permanently unclaimable behind a stamped column. */
    await exec.query(
      `
        UPDATE customer_coupons
        SET "redeemerCreditedAt" = NULL, "updatedAt" = $3
        WHERE id = $1 AND "tenantId" = $2 AND "redeemerCreditedAt" = $4
      `,
      [couponId, tenantId, new Date().toISOString(), claimed[0].redeemerCreditedAt],
    );

    return { credited: false, error: credit.error };
  }

  return { credited: true, amount };
}
