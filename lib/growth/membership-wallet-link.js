/*
 * Wallet entries carry the membership they belong to, so a membership's linked
 * payments are its own. Like the group-name index, this lives beside the
 * ensureSchema() tables rather than in migrations/.
 *
 * NOTE: imported by lib/core/mongodb.js, which also runs under bare Node, so
 * imports here keep their extensions.
 */
import { withTransaction } from "../core/transaction.mjs";

/*
 * Older entries only name the plan. One is linked when the customer has a
 * single membership it could be, or a single one created in the same moment
 * (enrolment writes both together). Anything else stays unlinked.
 */
const link = (matches) => `
  UPDATE wallet_transactions w
  SET "membershipId" = found.id
  FROM (
    SELECT w.id AS entry,
           CASE
             WHEN COUNT(*) = 1 THEN MIN(m.id)
             WHEN COUNT(*) FILTER (WHERE near.yes) = 1 THEN MIN(m.id) FILTER (WHERE near.yes)
           END AS id
    FROM wallet_transactions w
    JOIN customer_memberships m
      ON m."tenantId" = w."tenantId" AND m."customerId" = w."customerId"
    JOIN membership_plans p ON p.id = m."planId"
    CROSS JOIN LATERAL (
      SELECT ABS(EXTRACT(EPOCH FROM (
        NULLIF(w."createdAt", '')::timestamptz - NULLIF(m."createdAt", '')::timestamptz
      ))) <= 5 AS yes
    ) near
    WHERE w."membershipId" IS NULL AND ${matches}
    GROUP BY w.id
  ) found
  WHERE w.id = found.entry AND found.id IS NOT NULL
`;

export async function linkWalletEntries(db) {
  /* Refunds of a cancelled order that used a membership. */
  await db.query(`
    UPDATE wallet_transactions w
    SET "membershipId" = o."membershipId"
    FROM orders o
    WHERE w."membershipId" IS NULL
      AND w.reason = 'Refund - order cancelled'
      AND o.id = w."orderId"
      AND o."tenantId" = w."tenantId"
      AND o."membershipId" IS NOT NULL
  `);

  /* "<what happened> - <plan name>" */
  await db.query(
    link(`(w.reason LIKE 'Membership%' OR w.reason LIKE 'Duplicate %')
      AND RIGHT(w.reason, LENGTH(p.name) + 3) = ' - ' || p.name`),
  );

  await db.query(link(`w.reason = 'Membership top-up' AND m."sharedRunId" IS NOT NULL`));
}

/** Adds the column once, linking what was written before it. */
export async function ensureWalletMembershipLink(db) {
  const { rows } = await db.query(`
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'wallet_transactions' AND column_name = 'membershipId'
  `);

  if (rows.length) return;

  await withTransaction(db, async (client) => {
    await client.query(`ALTER TABLE wallet_transactions ADD COLUMN IF NOT EXISTS "membershipId" text`);
    await linkWalletEntries(client);
    await client.query(`
      CREATE INDEX IF NOT EXISTS wallet_transactions_membership_idx
      ON wallet_transactions ("membershipId") WHERE "membershipId" IS NOT NULL
    `);
  });
}
