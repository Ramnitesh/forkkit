/*
 * The credit on a membership as the usage history shows it: paid minus drawn, below zero when
 * overdrawn. Every member of a shared group holds their own credit, so this is always one
 * membership's own. Stored on each use when it happens, and kept right when a use is reversed.
 */

const round = (value) => Math.round(Number(value || 0) * 100) / 100;

/* The credit this membership holds now. */
export async function currentCredit(db, membershipId) {
  const { rows } = await db.query(
    `SELECT COALESCE("amountPaid" - "discountReceived", 0)::float8 AS credit FROM customer_memberships WHERE id = $1`,
    [membershipId],
  );
  return round(rows[0]?.credit);
}

/* The credit before and after a draw that has already been applied. */
export async function balanceAroundDraw(db, membershipId, drawn) {
  const after = await currentCredit(db, membershipId);
  return { balanceBefore: round(after + Number(drawn || 0)), balanceAfter: after };
}

/* A use was removed, so its draw is back: every later use of the same membership held that much more. */
export async function restoreLaterBalances(db, { membershipId, createdAt, drawn }) {
  const amount = Number(drawn || 0);
  if (!amount) return;

  await db.query(
    `
      UPDATE membership_usages
      SET "balanceBefore" = "balanceBefore" + $3,
          "balanceAfter" = "balanceAfter" + $3
      WHERE "membershipId" = $1 AND "createdAt" > $2 AND "balanceBefore" IS NOT NULL
    `,
    [membershipId, createdAt, amount],
  );
}
