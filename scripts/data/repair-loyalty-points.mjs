#!/usr/bin/env node
/**
 * Repairs loyalty points over-awarded by a misconfigured `pointsRate`.
 *
 * THE BUG
 * -------
 * `pointsRate` means "points earned per 100 spent". The field is easy to
 * misread as the spend threshold, so a store wanting "100 spent = 1
 * point" can save 100 - meaning 100 points per 100, i.e. 1 point per
 * rupee. A 159 order then banks 159 points instead of 1.
 *
 *   earned = Math.floor((total / 100) * pointsRate)     lib/growth/wallet.js
 *
 * WHY THIS SUBTRACTS A DELTA RATHER THAN RECOMPUTING
 * ----------------------------------------------------
 * `customers.points` is a bare integer with no ledger, and staff can move
 * it by hand via POST /api/business/wallet/adjust. Recomputing the
 * balance from `orders` would silently discard every manual credit.
 *
 * So instead of "what should this customer have?", this asks "how much
 * extra did the bug hand them?" and removes exactly that:
 *
 *   delta = pointsEarned(as recorded) - correctPointsEarned
 *   points = points - delta
 *
 * Correct pre-bug earnings and manual adjustments are untouched.
 *
 * WHICH ORDERS STILL HOLD THEIR POINTS
 * ------------------------------------
 * Points are banked on entry to `completed` and returned on exit, but
 * the return does NOT clear `orders."pointsEarned"` - that column is a
 * permanent record. So summing it blindly would claw back points that
 * were already returned. An order only still holds its points while it
 * is completed AND not yet unwound:
 *
 *   status = 'completed' AND "refundProcessed" IS NOT TRUE
 *
 * A re-completed order has `refundProcessed` cleared again, so it
 * correctly counts once more.
 *
 * `orders."pointsEarned"` IS DELIBERATELY LEFT UNTOUCHED. It is the
 * audit trail, and the cancellation path claws back using its value -
 * rewriting history here would make a later cancel return the wrong sum.
 *
 * REDEMPTIONS NEED NO REPAIR. `pointsRedeemed` is a count, and one point
 * is worth the same regardless of what it cost to earn.
 *
 * USAGE
 *   node --env-file=.env scripts/data/repair-loyalty-points.mjs
 *   node --env-file=.env scripts/data/repair-loyalty-points.mjs --tenant <id>
 *   node --env-file=.env scripts/data/repair-loyalty-points.mjs --rate 1 --set-rate
 *   node --env-file=.env scripts/data/repair-loyalty-points.mjs --apply
 *
 *   --rate N       rate each order SHOULD have earned at (default 1)
 *   --tenant ID    scope to one tenant (default: every tenant)
 *   --set-rate     also write `rate` to tenants.pointsRate (the root fix)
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
const SET_RATE = hasFlag("set-rate");
const RATE = Number(flagValue("rate", "1"));
const TENANT_ID = flagValue("tenant", null);

if (!Number.isFinite(RATE) || RATE < 0) {
  console.error("--rate must be a non-negative number");

  process.exit(1);
}

const { default: pg } = await import("pg");

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
});

/** Same formula as computePointsEarned in lib/growth/wallet.js. */
const correctPointsFor = (total, rate) => {
  const r = Math.max(0, Math.floor(rate));

  if (r <= 0) return 0;

  return Math.floor((Number(total || 0) / 100) * r);
};

const tenants = TENANT_ID
  ? [{ id: TENANT_ID }]
  : (
      await pool.query(
        `SELECT id, name, slug, "pointsRate", "pointValue" FROM tenants ORDER BY name`,
      )
    ).rows;

if (!tenants.length) {
  console.error("No tenants found.");

  process.exit(1);
}

console.log(
  `${APPLY ? "APPLYING" : "DRY RUN"} - target rate ${RATE} point(s) per ₹100\n`,
);

let grandTotal = { customers: 0, delta: 0 };

for (const tenant of tenants) {
  const { rows: orders } = await pool.query(
    `
      SELECT
        o.id,
        o."customerId",
        o.status,
        o.total,
        o."pointsEarned",
        o."pointsRedeemed",
        o."refundProcessed",
        c.name,
        c.phone,
        c.points
      FROM orders o
      JOIN customers c ON c.id = o."customerId"
      WHERE o."tenantId" = $1
        AND o.status = 'completed'
        AND o."refundProcessed" IS NOT TRUE
        AND COALESCE(o."pointsEarned", 0) > 0
    `,
    [tenant.id],
  );

  /*
   * Fold the per-order over-award into one delta per customer, and
   * refuse to drive any balance negative - an over-award can only ever
   * exceed what the customer was actually given, but a hand-edited
   * balance could be smaller, and silently clamping would hide a
   * discrepancy the operator needs to see.
   */
  const byCustomer = new Map();

  for (const order of orders) {
    const recorded = Number(order.pointsEarned || 0);
    const correct = correctPointsFor(order.total, RATE);
    const delta = recorded - correct;

    if (delta <= 0) continue;

    const entry = byCustomer.get(order.customerId) || {
      customerId: order.customerId,
      name: order.name,
      phone: order.phone,
      balance: Number(order.points || 0),
      delta: 0,
      orders: 0,
    };

    entry.delta += delta;
    entry.orders += 1;

    byCustomer.set(order.customerId, entry);
  }

  const fixes = [...byCustomer.values()].filter((e) => e.delta > 0);

  const label = tenant.name || tenant.slug || tenant.id;

  if (!fixes.length) {
    console.log(`  ${label} - nothing to repair`);

    continue;
  }

  const tenantDelta = fixes.reduce((sum, e) => sum + e.delta, 0);

  console.log(
    `  ${label} - current rate ${tenant.pointsRate} (earn), ` +
      `${tenant.pointValue} (redeem) · ${fixes.length} customer(s), ` +
      `${tenantDelta} excess point(s)`,
  );

  for (const fix of fixes.sort((a, b) => b.delta - a.delta)) {
    const after = fix.balance - fix.delta;

    const warning = after < 0 ? "  !! WOULD GO NEGATIVE, skipped" : "";

    console.log(
      `      ${(fix.name || "-").padEnd(22)} ${(fix.phone || "-").padEnd(12)}` +
        ` balance ${String(fix.balance).padStart(6)}` +
        ` - ${String(fix.delta).padStart(6)}` +
        ` = ${String(after).padStart(6)}` +
        `   (${fix.orders} order(s))${warning}`,
    );

    if (after >= 0 && APPLY) {
      await pool.query(
        `
          UPDATE customers
          SET points = points - $1::integer
          WHERE id = $2 AND "tenantId" = $3
        `,
        [fix.delta, fix.customerId, tenant.id],
      );
    }
  }

  if (APPLY) {
    if (SET_RATE && Number(tenant.pointsRate) !== RATE) {
      await pool.query(
        `UPDATE tenants SET "pointsRate" = $1 WHERE id = $2`,
        [Math.floor(RATE), tenant.id],
      );

      console.log(
        `      → tenants.pointsRate set to ${Math.floor(RATE)} (was ${tenant.pointsRate})`,
      );
    }

    grandTotal.customers += fixes.length;
    grandTotal.delta += tenantDelta;
  }

  console.log("");
}

if (APPLY) {
  console.log(
    `Done. ${grandTotal.customers} customer(s) adjusted, ` +
      `${grandTotal.delta} excess point(s) removed.`,
  );
} else {
  console.log("Dry run - nothing written. Re-run with --apply to commit.");
}
