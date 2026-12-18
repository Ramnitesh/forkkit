#!/usr/bin/env node
/**
 * Repairs members imported with a NEGATIVE balance before the overdraft fix.
 *
 * THE BUG
 * -------
 * The membership import used to save a balance of -120 on a 1000 plan as
 *
 *   pricePaid = 1120   amountPaid = 0   discountReceived = 0
 *
 * so the overdraft was extra money owed. Collecting 1000 then showed credit left 1000
 * (amountPaid - discountReceived) and 120 still due, instead of credit 880 and nothing due.
 * The import now saves the 120 as credit already drawn:
 *
 *   pricePaid = 1000   amountPaid = 0   discountReceived = 120
 *
 * so paying 1000 gives credit left 880 and due 0.
 *
 * WHAT THIS DOES
 * --------------
 * For each affected membership: debt = pricePaid - plan price, then
 *
 *   pricePaid        = plan price
 *   discountReceived = discountReceived + debt
 *
 * amountPaid is left alone, so whatever was already collected stays collected.
 *
 * WHICH MEMBERSHIPS COUNT
 * -----------------------
 * Only ones the import created (its idempotency key ends in :customerId:planId, which a
 * manual enrollment's key never does), individual (no shared run), active or expired, and
 * with pricePaid above the plan's price. Re-running finds nothing, because a repaired row no
 * longer has pricePaid above the price.
 *
 * SKIPPED, FOR A PERSON TO LOOK AT
 * --------------------------------
 * - amountPaid above the plan price (the customer paid the overdraft in cash as well):
 *   repairing it would drop money, so it is listed, not changed.
 * - The plan's price was lowered after the import: pricePaid then also exceeds the price with
 *   no overdraft. This script cannot tell the two apart, so READ THE DRY RUN before applying,
 *   and use --ids or --before to limit it. (--before is the date the fix went live: only
 *   memberships created earlier can have the old shape.)
 *
 * USAGE
 *   node --env-file=.env scripts/data/repair-imported-overdrawn-memberships.mjs
 *   node --env-file=.env scripts/data/repair-imported-overdrawn-memberships.mjs --tenant <id>
 *   node --env-file=.env scripts/data/repair-imported-overdrawn-memberships.mjs --before 2026-12-20
 *   node --env-file=.env scripts/data/repair-imported-overdrawn-memberships.mjs --ids <id>,<id>
 *   node --env-file=.env scripts/data/repair-imported-overdrawn-memberships.mjs --apply
 *
 *   --tenant ID    scope to one tenant (default: every tenant)
 *   --before DATE  only memberships created before this date (YYYY-MM-DD)
 *   --ids LIST     only these membership ids, comma separated
 *   --apply        perform the writes; without it this only reports
 *
 * Dry run is the default and prints exactly what --apply would do.
 */

const argv = process.argv.slice(2);

const hasFlag = (name) => argv.includes(`--${name}`);

const flagValue = (name, fallback = null) => {
  const i = argv.indexOf(`--${name}`);

  return i === -1 ? fallback : argv[i + 1];
};

const APPLY = hasFlag("apply");
const TENANT_ID = flagValue("tenant", null);
const BEFORE = flagValue("before", null);
const IDS = (flagValue("ids", "") || "").split(",").map((id) => id.trim()).filter(Boolean);

if (BEFORE && Number.isNaN(Date.parse(BEFORE))) {
  console.error("--before must be a date like 2026-12-20");

  process.exit(1);
}

const money = (value) => `₹${Number(value).toLocaleString("en-IN")}`;
const round = (value) => Math.round(Number(value) * 100) / 100;

const { default: pg } = await import("pg");

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
});

const params = [];
const conditions = [
  `m."sharedRunId" IS NULL`,
  `m.status IN ('active', 'expired')`,
  `m."idempotencyKey" LIKE '%:' || m."customerId" || ':' || m."planId"`,
  `m."pricePaid" > p.price`,
];

if (TENANT_ID) {
  params.push(TENANT_ID);
  conditions.push(`m."tenantId" = $${params.length}`);
}

if (BEFORE) {
  params.push(new Date(BEFORE).toISOString());
  conditions.push(`m."createdAt" < $${params.length}`);
}

if (IDS.length) {
  params.push(IDS);
  conditions.push(`m.id = ANY($${params.length}::text[])`);
}

const { rows } = await pool.query(
  `
    SELECT m.id, m."tenantId", m.status, m."pricePaid", m."amountPaid", m."discountReceived",
           p.name AS "planName", p.price AS "planPrice", c.name, c.phone
    FROM customer_memberships m
    JOIN membership_plans p ON p.id = m."planId" AND p."tenantId" = m."tenantId"
    JOIN customers c ON c.id = m."customerId"
    WHERE ${conditions.join(" AND ")}
    ORDER BY m."tenantId", m."createdAt"
  `,
  params,
);

console.log(`${APPLY ? "APPLYING" : "DRY RUN"} - ${rows.length} imported membership(s) with pricePaid above the plan price\n`);

const fixes = [];
const review = [];

for (const row of rows) {
  const planPrice = round(row.planPrice);
  const debt = round(Number(row.pricePaid) - planPrice);
  const label = `${row.name || row.phone} · ${row.planName} (${row.id})`;

  if (Number(row.amountPaid) > planPrice) {
    review.push({ label, reason: `paid ${money(row.amountPaid)}, above the plan price ${money(planPrice)}` });
    continue;
  }

  fixes.push({ ...row, planPrice, debt });

  const used = round(Number(row.discountReceived) + debt);
  const creditNow = Math.max(0, round(Number(row.amountPaid) - Number(row.discountReceived)));
  const creditAfter = Math.max(0, round(Number(row.amountPaid) - used));

  console.log(
    `  ${label}\n` +
      `      price ${money(row.pricePaid)} → ${money(planPrice)}, used ${money(row.discountReceived)} → ${money(used)}, ` +
      `paid ${money(row.amountPaid)}\n` +
      `      credit left ${money(creditNow)} → ${money(creditAfter)}, due ${money(Math.max(0, round(row.pricePaid - row.amountPaid)))} → ${money(Math.max(0, round(planPrice - row.amountPaid)))}`,
  );
}

if (review.length) {
  console.log("\nNeeds a person's look (not changed):");
  for (const item of review) console.log(`  ${item.label}: ${item.reason}`);
}

if (!APPLY) {
  console.log(`\n${fixes.length} would be repaired. Dry run - nothing written. Re-run with --apply to commit.`);
  await pool.end();
  process.exit(0);
}

const client = await pool.connect();
let repaired = 0;

try {
  await client.query("BEGIN");

  for (const fix of fixes) {
    /* The WHERE repeats what was read, so a row changed since (a payment, a repair) is left alone. */
    const result = await client.query(
      `
        UPDATE customer_memberships
        SET "pricePaid" = $2, "discountReceived" = "discountReceived" + $3
        WHERE id = $1 AND "pricePaid" = $4 AND "discountReceived" = $5
      `,
      [fix.id, fix.planPrice, fix.debt, fix.pricePaid, fix.discountReceived],
    );

    repaired += result.rowCount;
  }

  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  console.error("Failed, nothing was changed:", error);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}

if (!process.exitCode) {
  console.log(`\nDone. ${repaired} of ${fixes.length} membership(s) repaired${repaired < fixes.length ? " (the rest changed while this ran; run it again)" : ""}.`);
}
