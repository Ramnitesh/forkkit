#!/usr/bin/env node
/**
 * Clears the credit balance saved on each use of a SHARED membership.
 *
 * For a short while the saved balance was worked out from the whole group's credit, but every
 * member of a group holds their own. Those figures are wrong. Clearing them makes the usage
 * history work them out again from each member's own credit. Uses of a solo membership were
 * right and are left alone.
 *
 *   node --env-file=.env scripts/data/clear-shared-usage-balances.mjs            (report only)
 *   node --env-file=.env scripts/data/clear-shared-usage-balances.mjs --apply    (write)
 */
const APPLY = process.argv.includes("--apply");

const { default: pg } = await import("pg");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL });

const WHERE = `
  FROM membership_usages u
  JOIN customer_memberships m ON m.id = u."membershipId"
  WHERE m."sharedRunId" IS NOT NULL AND u."balanceBefore" IS NOT NULL
`;

try {
  const { rows } = await pool.query(`SELECT COUNT(*)::int AS n ${WHERE}`);
  console.log(`${rows[0].n} saved balance(s) on shared-membership uses.`);

  if (!APPLY) {
    console.log("Dry run. Add --apply to clear them.");
  } else if (rows[0].n > 0) {
    const result = await pool.query(
      `UPDATE membership_usages SET "balanceBefore" = NULL, "balanceAfter" = NULL
       WHERE id IN (SELECT u.id ${WHERE})`,
    );
    console.log(`Cleared ${result.rowCount}.`);
  }
} finally {
  await pool.end();
}
