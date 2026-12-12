import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "./mongodb.js";
import { getActiveFeatures } from "./features.js";
import { withTransaction } from "./transaction.mjs";

/**
 * Wallet + loyalty require the customerWallet feature activation.
 */
export async function tenantHasWallet(tenantId) {
  const features = await getTenantEnabledModules(tenantId);

  return features.includes("customerWallet");
}

/**
 * Authoritative feature set for a tenant, resolved from the Features
 * marketplace (feature_activations). Everything that gates an API
 * route goes through here.
 */
export async function getTenantEnabledModules(tenantId) {
  return getActiveFeatures(tenantId);
}

/**
 * Loyalty settings for a tenant: points earned per ₹100 spent and the
 * currency value of one point when redeeming.
 */
export async function getLoyaltySettings(tenantId) {
  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT "pointsRate", "pointValue"
      FROM tenants
      WHERE id = $1
      LIMIT 1
    `,
    [tenantId],
  );

  const row = rows[0] || {};

  return {
    pointsRate: Math.max(0, Math.floor(Number(row.pointsRate || 0))),
    pointValue: Math.max(0, Number(row.pointValue || 1)),
  };
}

/* =========================================================
   MEMBERSHIP TIERS
========================================================= */

/**
 * Highest tier whose minSpend the customer's lifetime spend has crossed.
 */
export async function resolveMembershipTier(tenantId, lifetimeSpend) {
  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT id
      FROM membership_tiers
      WHERE "tenantId" = $1
        AND "minSpend" <= $2
      ORDER BY "minSpend" DESC
      LIMIT 1
    `,
    [tenantId, Number(lifetimeSpend || 0)],
  );

  return rows[0]?.id || null;
}

/**
 * Re-resolve the tier after spend changes. Returns the tier id or null.
 */
export async function syncCustomerMembershipTier(tenantId, customerId) {
  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT "lifetimeSpend"
      FROM customers
      WHERE id = $1 AND "tenantId" = $2
      LIMIT 1
    `,
    [customerId, tenantId],
  );

  if (!rows[0]) return null;

  const tierId = await resolveMembershipTier(tenantId, rows[0].lifetimeSpend);

  await db.query(
    `
      UPDATE customers
      SET "membershipTierId" = $1
      WHERE id = $2 AND "tenantId" = $3
    `,
    [tierId, customerId, tenantId],
  );

  return tierId;
}

/* =========================================================
   WALLET LEDGER
========================================================= */

/**
 * A customer's stored wallet balance, or 0 when they have none.
 *
 * Separate from applyWalletTransaction because the order-settlement grace
 * path has to know whether there is anything worth drawing BEFORE it moves
 * anything - the point is to allow settling a lapsed wallet's leftover
 * balance, and to explain the refusal when there isn't one. The
 * authoritative guard stays the `walletBalance >= amount` condition inside
 * the transaction; this is read-only.
 */
export async function getCustomerWalletBalance({
  tenantId,
  customerId,
  db = null,
}) {
  if (!customerId) return 0;

  const client = db || getDb();

  const { rows } = await client.query(
    `
      SELECT "walletBalance"
      FROM customers
      WHERE id = $1
        AND "tenantId" = $2
      LIMIT 1
    `,
    [customerId, tenantId],
  );

  return Math.max(0, Number(rows[0]?.walletBalance || 0));
}

/**
 * Append a wallet transaction and update the customer balance.
 *
 * The balance update is conditioned on the current balance for debits,
 * so a concurrent order cannot overdraw the wallet:
 *
 *   UPDATE customers SET "walletBalance" = "walletBalance" - x
 *   WHERE ... AND "walletBalance" >= x
 *
 * Returns { ok, balance } - ok=false means insufficient balance.
 *
 * type: 'credit' | 'debit'
 */
/**
 * The only writer of a wallet balance and its ledger entry, which are saved
 * together. Pass `db` as a client with an open transaction to make them part of
 * it; with no `db`, or a pool, this opens its own.
 */
export async function applyWalletTransaction({
  tenantId,
  customerId,
  type,
  amount,
  reason = null,
  orderId = null,
  createdBy = null,
  /*
   * Lets a debit take the balance below zero.
   *
   * Only the coupon clawback sets this. The immediate coupon credit is
   * spendable, so by the time an order is cancelled the customer may already
   * have spent it elsewhere - and the tenant is still owed the reversal. A
   * refused debit would leave the bonus in the wallet forever, which is the
   * exact loss the clawback exists to prevent.
   *
   * A negative balance is self-correcting rather than a special state: normal
   * debits keep the `walletBalance >= amount` guard, so wallet payment simply
   * fails until the customer earns the balance back. Nothing else has to
   * understand "in debt".
   */
  allowNegative = false,
  db = null,
}) {
  await ensureSchema();

  const value = Number(amount);

  if (!Number.isFinite(value) || value <= 0) {
    return { ok: false, error: "Invalid amount" };
  }

  if (!["credit", "debit"].includes(type)) {
    return { ok: false, error: "Invalid transaction type" };
  }

  const entry = {
    tenantId, customerId, type, value, reason, orderId, createdBy, allowNegative,
  };
  const target = db || getDb();

  /* Only a pool has `totalCount`. Its queries can each take a different
     connection, so it cannot hold the two writes together by itself. */
  return typeof target.totalCount === "number"
    ? withTransaction(target, (client) => writeWalletEntry(client, entry))
    : writeWalletEntry(target, entry);
}

async function writeWalletEntry(
  exec,
  { tenantId, customerId, type, value, reason, orderId, createdBy, allowNegative },
) {
  const signed = type === "credit" ? value : -value;

  const guard =
    type === "debit" && !allowNegative ? ` AND "walletBalance" >= $4` : "";

  /*
   * The guard is what references $4, so the params have to be built with it
   * rather than by type alone. Passing a fourth value against SQL that never
   * mentions it is a bind error, which would have made every allowed-negative
   * debit fail.
   */
  const { rows } = await exec.query(
    `
      UPDATE customers
      SET "walletBalance" = "walletBalance" + ($3::double precision)
      WHERE id = $1
        AND "tenantId" = $2
        AND "isActive" = true
        ${guard}
      RETURNING "walletBalance"
    `,
    guard ? [customerId, tenantId, signed, value] : [customerId, tenantId, signed],
  );

  if (!rows[0]) {
    return {
      ok: false,
      error: type === "debit" ? "Insufficient wallet balance" : "Customer not found",
    };
  }

  const balanceAfter = Number(rows[0].walletBalance);

  await exec.query(
    `
      INSERT INTO wallet_transactions (
        id,
        "tenantId",
        "customerId",
        type,
        amount,
        reason,
        "orderId",
        "balanceAfter",
        "createdBy",
        "createdAt"
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    `,
    [
      uuid(),
      tenantId,
      customerId,
      type,
      value,
      reason,
      orderId,
      balanceAfter,
      createdBy,
      new Date().toISOString(),
    ],
  );

  return { ok: true, balance: balanceAfter };
}

/* =========================================================
   LOYALTY POINTS
========================================================= */

/**
 * Add (positive) or subtract (negative) loyalty points.
 */
export async function adjustCustomerPoints(tenantId, customerId, delta) {
  await ensureSchema();

  const db = getDb();

  const change = Math.trunc(Number(delta || 0));

  if (!Number.isFinite(change) || change === 0) {
    return { ok: false, error: "Invalid points delta" };
  }

  const guard = change < 0 ? ` AND points >= $4` : "";

  const { rows } = await db.query(
    `
      UPDATE customers
      SET points = points + ($3::integer)
      WHERE id = $1 AND "tenantId" = $2 ${guard}
      RETURNING points
    `,
    change < 0
      ? [customerId, tenantId, change, Math.abs(change)]
      : [customerId, tenantId, change],
  );

  if (!rows[0]) {
    return { ok: false, error: "Insufficient points or customer not found" };
  }

  return { ok: true, points: Number(rows[0].points) };
}

/**
 * Points earned for an order total, per the tenant's pointsRate
 * (points per 100 spent).
 */
export function computePointsEarned(total, pointsRate) {
  const rate = Math.max(0, Math.floor(Number(pointsRate || 0)));

  if (rate <= 0) return 0;

  return Math.floor((Number(total || 0) / 100) * rate);
}

/**
 * Discount value for redeeming N points.
 */
export function computePointsDiscount(points, pointValue) {
  const value = Math.max(0, Number(pointValue || 1));

  return Math.max(0, Math.floor(Number(points || 0))) * value;
}
