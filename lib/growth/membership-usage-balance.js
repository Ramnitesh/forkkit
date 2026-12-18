/*
 * The credit on a membership as the usage history shows it: paid minus drawn, below zero when
 * overdrawn. A shared run draws from one pool, so every member of the run counts together.
 * Stored on each use when it happens, and kept right when a use is reversed.
 */

const round = (value) => Math.round(Number(value || 0) * 100) / 100;

/* The credit held now by the membership, or by its whole shared run. */
export async function currentCredit(db, membershipId) {
  const { rows } = await db.query(
    `
      SELECT COALESCE(SUM(p."amountPaid" - p."discountReceived"), 0)::float8 AS credit
      FROM customer_memberships m
      JOIN customer_memberships p
        ON p.id = m.id OR (m."sharedRunId" IS NOT NULL AND p."sharedRunId" = m."sharedRunId")
      WHERE m.id = $1
    `,
    [membershipId],
  );
  return round(rows[0]?.credit);
}

/* The credit before and after a draw that has already been applied. */
export async function balanceAroundDraw(db, membershipId, drawn) {
  const after = await currentCredit(db, membershipId);
  return { balanceBefore: round(after + Number(drawn || 0)), balanceAfter: after };
}

/*
 * A use was removed, so its draw is back in the pool: every later use of the same run held that
 * much more, before and after.
 */
export async function restoreLaterBalances(db, { membershipId, createdAt, drawn }) {
  const amount = Number(drawn || 0);
  if (!amount) return;

  await db.query(
    `
      UPDATE membership_usages u
      SET "balanceBefore" = u."balanceBefore" + $3,
          "balanceAfter" = u."balanceAfter" + $3
      WHERE u."createdAt" > $2
        AND u."balanceBefore" IS NOT NULL
        AND u."membershipId" IN (
          SELECT p.id
          FROM customer_memberships m
          JOIN customer_memberships p
            ON p.id = m.id OR (m."sharedRunId" IS NOT NULL AND p."sharedRunId" = m."sharedRunId")
          WHERE m.id = $1
        )
    `,
    [membershipId, createdAt, amount],
  );
}
