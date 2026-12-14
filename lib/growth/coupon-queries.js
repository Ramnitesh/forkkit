/*
 * Reading coupons for the business dashboard, checkout and the storefront,
 * including the sweep that expires overdue ones before they are shown.
 */
import { getDb, ensureSchema } from "../core/mongodb.js";
import { getTenantEnabledModules } from "./wallet.js";
import { availableRedeemerBonus } from "./coupon-rules.js";
import { getProgram } from "./coupon-program.js";
import { getOrCreateCouponCode } from "./coupon-binding.js";

/** Coupon lifecycle. `qualified` means the order passed every check. */
export const COUPON_STATUSES = [
  "pending",
  "qualified",
  "credited",
  "expired",
  "rejected",
];

/** Map a `customer_coupons` row to the API shape. */
export function mapCouponRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenantId,
    sharerCustomerId: row.sharerCustomerId || null,
    redeemerCustomerId: row.redeemerCustomerId || null,
    code: row.code || null,
    status: row.status,
    sharerRewardAmount: Number(row.sharerRewardAmount || 0),
    redeemerRewardAmount: Number(row.redeemerRewardAmount || 0),
    qualifyingOrderId: row.qualifyingOrderId || null,
    qualifyingOrderType: row.qualifyingOrderType || null,
    qualifyingOrderTotal:
      row.qualifyingOrderTotal === null || row.qualifyingOrderTotal === undefined
        ? null
        : Number(row.qualifyingOrderTotal),
    redeemedAt: row.redeemedAt || null,
    expiresAt: row.expiresAt || null,
    qualifiedAt: row.qualifiedAt || null,
    sharerCreditedAt: row.sharerCreditedAt || null,
    redeemerCreditedAt: row.redeemerCreditedAt || null,
    redeemerClawbackedAt: row.redeemerClawbackedAt || null,
    redeemerApplied: Number(row.redeemerApplied || 0),
    /* Whether the redeemer customer is currently holding the bonus. The clawback
       clears `redeemerCreditedAt`, so this is false after a reversal even
       though the credit happened - `status` cannot tell you either, since a
       clawed-back coupon is often still 'pending'. */
    redeemerBonusHeld: Boolean(row.redeemerCreditedAt),
    /* How much of that bonus is still unspent. Less than the reward once it
       has been drawn on an order, and zero once it is fully used. */
    redeemerBonusAvailable: availableRedeemerBonus({
      redeemerCreditedAt: row.redeemerCreditedAt,
      redeemerRewardAmount: row.redeemerRewardAmount,
      redeemerApplied: row.redeemerApplied,
    }),
    boundBy: row.boundBy || null,
    boundByUserId: row.boundByUserId || null,
    sharerName: row.sharerName ?? null,
    redeemerName: row.redeemerName ?? null,
    sharerPhone: row.sharerPhone ?? null,
    redeemerPhone: row.redeemerPhone ?? null,
    createdAt: row.createdAt || null,
    updatedAt: row.updatedAt || null,
  };
}

/** The columns both customer names need, joined once in one place. */
const COUPON_SELECT = `
  SELECT
    cr.*,
    rc.name AS "sharerName",
    rc.phone AS "sharerPhone",
    dc.name AS "redeemerName",
    dc.phone AS "redeemerPhone"
  FROM customer_coupons cr
  LEFT JOIN customers rc
    ON rc.id = cr."sharerCustomerId"
  LEFT JOIN customers dc
    ON dc.id = cr."redeemerCustomerId"
`;

/**
 * Flip overdue pending coupons to 'expired'. Cheap single UPDATE and
 * safe to call on every read path that shows the list.
 */
export async function expireStaleCoupons(tenantId) {
  if (!tenantId) return 0;

  await ensureSchema();

  const db = getDb();
  const nowIso = new Date().toISOString();

  const { rowCount } = await db.query(
    `
      UPDATE customer_coupons
      SET status = 'expired', "updatedAt" = $2
      WHERE "tenantId" = $1
        AND status = 'pending'
        AND "expiresAt" IS NOT NULL
        AND "expiresAt" <= $2
    `,
    [tenantId, nowIso],
  );

  return rowCount || 0;
}

/**
 * The business-side coupon list plus the counts that drive the stat
 * strip. Expired coupons are swept first so the numbers agree with the
 * rows underneath them.
 */
export async function listCoupons(tenantId, { status = null, search = "", limit = 100 } = {}) {
  await ensureSchema();

  await expireStaleCoupons(tenantId);

  const db = getDb();

  const params = [tenantId];
  const where = [`cr."tenantId" = $1`];

  const normalizedStatus = String(status || "").trim().toLowerCase();
  if (normalizedStatus && COUPON_STATUSES.includes(normalizedStatus)) {
    params.push(normalizedStatus);
    where.push(`cr.status = $${params.length}`);
  }

  const term = String(search || "").trim();
  if (term) {
    params.push(`%${term.toLowerCase()}%`);
    where.push(
      `(LOWER(COALESCE(rc.name, '')) LIKE $${params.length}
        OR LOWER(COALESCE(dc.name, '')) LIKE $${params.length}
        OR LOWER(COALESCE(rc.phone, '')) LIKE $${params.length}
        OR LOWER(COALESCE(dc.phone, '')) LIKE $${params.length}
        OR LOWER(COALESCE(cr.code, '')) LIKE $${params.length})`,
    );
  }

  params.push(Math.min(500, Math.max(1, Number(limit) || 100)));

  const { rows } = await db.query(
    `
      ${COUPON_SELECT}
      WHERE ${where.join(" AND ")}
      ORDER BY cr."createdAt" DESC
      LIMIT $${params.length}
    `,
    params,
  );

  const { rows: stats } = await db.query(
    `
      SELECT
        COUNT(*)::int AS "total",
        COUNT(*) FILTER (WHERE status = 'pending')::int AS "pending",
        COUNT(*) FILTER (WHERE status = 'qualified')::int AS "qualified",
        COUNT(*) FILTER (WHERE status = 'credited')::int AS "credited",
        COUNT(*) FILTER (WHERE status = 'expired')::int AS "expired",
        COUNT(*) FILTER (WHERE status = 'rejected')::int AS "rejected",
        COALESCE(SUM("sharerRewardAmount") FILTER (WHERE status = 'credited'), 0)
          AS "paidOut"
      FROM customer_coupons
      WHERE "tenantId" = $1
    `,
    [tenantId],
  );

  const summary = stats[0] || {};

  return {
    coupons: rows.map(mapCouponRow),
    stats: {
      total: Number(summary.total || 0),
      pending: Number(summary.pending || 0),
      qualified: Number(summary.qualified || 0),
      credited: Number(summary.credited || 0),
      expired: Number(summary.expired || 0),
      rejected: Number(summary.rejected || 0),
      paidOut: Number(summary.paidOut || 0),
    },
  };
}

/**
 * One coupon row, scoped to the tenant.
 */
export async function getCoupon(tenantId, couponId) {
  if (!tenantId || !couponId) return null;

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      ${COUPON_SELECT}
      WHERE cr.id = $1
        AND cr."tenantId" = $2
      LIMIT 1
    `,
    [couponId, tenantId],
  );

  return mapCouponRow(rows[0]);
}

/**
 * The coupon a specific customer was brought in by, or null.
 *
 * Used by the business customer dialog so a tenant can see whether the
 * customer already has a code applied before trying to enter one.
 */
export async function getCouponForRedeemerCustomer(tenantId, customerId) {
  if (!tenantId || !customerId) return null;

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      ${COUPON_SELECT}
      WHERE cr."tenantId" = $1
        AND cr."redeemerCustomerId" = $2
      LIMIT 1
    `,
    [tenantId, customerId],
  );

  return rows[0] ? mapCouponRow(rows[0]) : null;
}

/**
 * The signup bonus this customer is currently holding, or null.
 *
 * Checkout and booking call this to auto-apply the bonus to the payment. Two
 * things matter here:
 *
 * - `redeemerBonusHeld` is the gate, not `status`. The bonus is in the balance
 *   exactly while `redeemerCreditedAt` is set, so a reversal (which clears it)
 *   reads as null and a coupon that already qualified still reads as held.
 * - The amount is the bonus alone, never the wallet balance. A wallet holds
 *   earned bonus mixed with the customer's own topped-up cash, and this is
 *   spent without them touching a toggle - so it must not reach past the
 *   reward to the money they paid in.
 *
 * Returns `{ amount, couponId, earnedAt }`.
 */
export async function getHeldRedeemerBonus(tenantId, customerId) {
  const coupon = await getCouponForRedeemerCustomer(tenantId, customerId);

  if (!coupon?.redeemerBonusHeld) return null;

  /*
   * What is left of the bonus, not what it was worth. A bonus already spent
   * on a previous order leaves `redeemerCreditedAt` set, so reading the
   * original reward here would keep offering money that is no longer in the
   * wallet.
   */
  const amount = Number(coupon.redeemerBonusAvailable || 0);

  if (!(amount > 0)) return null;

  return {
    amount,
    rewardAmount: Number(coupon.redeemerRewardAmount || 0),
    couponId: coupon.id,
    earnedAt: coupon.redeemerCreditedAt,
  };
}

/**
 * The coupons a specific customer has brought in, newest first.
 *
 * The business customer dialog shows this next to the code they arrived with,
 * so a tenant can see the whole picture for one person: who sent them, and
 * who they sent.
 */
export async function listCouponsBySharer(tenantId, customerId, limit = 20) {
  if (!tenantId || !customerId) return [];

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      ${COUPON_SELECT}
      WHERE cr."tenantId" = $1
        AND cr."sharerCustomerId" = $2
      ORDER BY cr."createdAt" DESC
      LIMIT $3
    `,
    [tenantId, customerId, Number(limit) || 20],
  );

  return rows.map(mapCouponRow);
}

/**
 * Everything the storefront Coupons tab needs: the customer's own
 * code, the people they redeemer, and how much wallet credit those
 * coupons have actually paid them.
 *
 * Only ever called with a customer id that came out of
 * `requireCustomer`, so the tenantId in the JWT is authoritative here.
 */
export async function getCustomerCouponSummary(tenantId, customerId) {
  await ensureSchema();

  await expireStaleCoupons(tenantId);

  const db = getDb();

  /*
   * The storefront only reports the program as running when the tenant
   * has paid for the `coupons` feature - the config alone (which even
   * defaults to an active row) must not light the tab up for a store
   * that never bought it.
   */
  const modules = await getTenantEnabledModules(tenantId);

  const featureEnabled = modules.includes("coupons");

  const program = await getProgram(tenantId);
  const code = await getOrCreateCouponCode(tenantId, customerId);

  const { rows } = await db.query(
    `
      ${COUPON_SELECT}
      WHERE cr."tenantId" = $1
        AND cr."sharerCustomerId" = $2
      ORDER BY cr."createdAt" DESC
      LIMIT 200
    `,
    [tenantId, customerId],
  );

  const coupons = rows.map(mapCouponRow);

  /*
   * The other direction: coupons this customer was brought in by.
   *
   * The summary used to be outbound-only, which meant a customer who arrived
   * via someone else's code had their bonus land in the wallet with nothing
   * anywhere in the UI explaining it. Now that the bonus is credited
   * immediately they need to see it.
   *
   * A customer can be both - sharer and redeemer - so this is read
   * separately rather than derived from the outbound list.
   */
  const { rows: inboundRows } = await db.query(
    `
      ${COUPON_SELECT}
      WHERE cr."tenantId" = $1
        AND cr."redeemerCustomerId" = $2
      ORDER BY cr."createdAt" DESC
      LIMIT 5
    `,
    [tenantId, customerId],
  );

  const inbound = inboundRows.map(mapCouponRow)[0] || null;

  /* Only money that actually landed counts as earned. */
  const earned = coupons
    .filter((coupon) => coupon.sharerCreditedAt)
    .reduce((sum, coupon) => sum + coupon.sharerRewardAmount, 0);

  const pending = coupons.filter((coupon) => coupon.status === "pending").length;

  return {
    code: code.ok ? code.code : null,
    /* Zero rewards (or the feature not being purchased) mean the program
       is off for this tenant, so the storefront should hide the section. */
    isActive: Boolean(
      featureEnabled &&
        program?.isActive &&
        (program.sharerRewardAmount > 0 || program.redeemerRewardAmount > 0),
    ),
    program: program
      ? {
          sharerRewardAmount: program.sharerRewardAmount,
          redeemerRewardAmount: program.redeemerRewardAmount,
          minOrderValue: program.minOrderValue,
          attributionWindowDays: program.attributionWindowDays,
          qualifiesOn: program.qualifiesOn,
          /* Included to match mapProgramRow's shape. The storefront does not
             render it today, but omitting it here meant it read back as
             `undefined` - which any future copy about "after your first paid
             order" would then report as false. */
          requirePaid: program.requirePaid,
        }
      : null,
    coupons,
    /*
     * The coupon that brought THIS customer in, if any.
     *
     * Only a first name is exposed. The redeemer customer already knows who
     * sent them the code, so this confirms rather than reveals - and it keeps
     * the response from becoming a directory lookup by phone number.
     */
    sharedBy: inbound
      ? {
          id: inbound.id,
          firstName: (inbound.sharerName || "").trim().split(/\s+/)[0] || "A friend",
          redeemedAt: inbound.redeemedAt,
          status: inbound.status,
          rewardAmount: inbound.redeemerRewardAmount,
          /* Whether the bonus was credited and not clawed back. NOT the same as
             "still in the wallet" - spending it is an ordinary debit that leaves
             this stamp set. Use bonusAvailable for money the customer can
             actually spend today. */
          bonusHeld: inbound.redeemerBonusHeld,
          /* What is genuinely left to spend, which drops as it is used and is
             zero once it is gone or has been reversed. */
          bonusAvailable: Number(inbound.redeemerBonusAvailable || 0),
          bonusApplied: Number(inbound.redeemerApplied || 0),
          bonusCreditedAt: inbound.redeemerCreditedAt,
          bonusClawbackedAt: inbound.redeemerClawbackedAt,
          sharerRewardAmount: inbound.sharerRewardAmount,
          /* False once their own first order has qualified the coupon. */
          sharerCredited: Boolean(inbound.sharerCreditedAt),
        }
      : null,
    stats: {
      total: coupons.length,
      credited: coupons.filter((coupon) => coupon.status === "credited").length,
      pending,
      earned: Math.round(earned * 100) / 100,
    },
  };
}
