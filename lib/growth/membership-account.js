/*
 * A customer's memberships as the storefront account shows them: the same
 * money figures the business customer page uses.
 */
import { getDb } from "../core/mongodb";
import { amountDue, creditLeft, overdrawn, paidAmount } from "./membership-balance.js";
import { coveredProducts, itemUsageCounts } from "./membership-discount";
import { getSharedRunView } from "./membership-shared-runs";

/* Every run the customer has held, active ones first. */
async function listRows(tenantId, customerId) {
  const { rows } = await getDb().query(
    `
      SELECT
        m.id, m."planId", m."groupId", m."sharedRunId", m.status,
        m."startedAt", m."expiresAt", m."usesCount", m."pricePaid", m."amountPaid",
        m."discountReceived", m."discountSaved", m."walletUsed", m."totalSpend",
        p.name AS "planName", p."discountPercent", p.benefits,
        p."applicableProductIds", p."applicableCategoryIds",
        p."maxUsesPerMembership", p."maxUsesPerItem"
      FROM customer_memberships m
      JOIN membership_plans p ON p.id = m."planId"
      WHERE m."tenantId" = $1 AND m."customerId" = $2
      ORDER BY (m.status = 'active') DESC, m."createdAt" DESC
      LIMIT 25
    `,
    [tenantId, customerId],
  );

  return rows;
}

async function describe(tenantId, customerId, row) {
  const db = getDb();
  /* null = the plan covers everything. */
  const covered = await coveredProducts(tenantId, row);
  const coveredProductIds = covered ? covered.map((item) => String(item.id)) : null;
  const applicableNames = (covered || []).slice(0, 30).map((item) => item.name);

  const maxUses = Math.max(0, Math.floor(Number(row.maxUsesPerMembership || 0)));
  const maxUsesPerItem = Math.max(0, Math.floor(Number(row.maxUsesPerItem || 0)));
  const usesCount = Math.max(0, Number(row.usesCount || 0));
  const deducted = Math.max(0, Number(row.discountReceived || 0));

  /* A shared run has its own activity feed; a solo member gets this one. */
  const history = row.sharedRunId
    ? []
    : (
        await db.query(
          `
            SELECT id, "orderId", type, "itemsUsed", "discountAmount",
                   "balanceDraw", "createdAt"
            FROM membership_usages
            WHERE "tenantId" = $1 AND "membershipId" = $2
            ORDER BY "createdAt" DESC
            LIMIT 50
          `,
          [tenantId, row.id],
        )
      ).rows;

  return {
    id: row.id,
    status: row.status,
    planName: row.planName,
    startedAt: row.startedAt,
    expiresAt: row.expiresAt,
    discountPercent: row.discountPercent,
    benefits: Array.isArray(row.benefits) ? row.benefits : [],
    applicableNames,
    coveredProductIds,
    history,
    maxUsesPerItem,
    itemUses: maxUsesPerItem ? await itemUsageCounts(db, row.id) : {},
    usesCount,
    maxUses,
    usesRemaining: maxUses > 0 ? Math.max(0, maxUses - usesCount) : null,
    isShared: Boolean(row.sharedRunId),
    sharedRunId: row.sharedRunId || null,
    groupId: row.groupId || null,
    /*
     * `contributed` is what the member agreed to pay and decides whether the
     * plan is balance-capped; `paid` is the money received. `used`/`deducted`
     * is credit drawn, `saved` the discount granted.
     */
    contributed: Math.max(0, Number(row.pricePaid || 0)),
    paid: paidAmount(row),
    due: amountDue(row),
    used: deducted,
    deducted,
    saved: Math.max(0, Number(row.discountSaved || 0)),
    spent: Math.max(0, Number(row.totalSpend || 0)),
    walletUsed: Math.max(0, Number(row.walletUsed || 0)),
    remaining: creditLeft(row),
    overdrawn: overdrawn(row),
    /* Names only - no cohort member's phone beyond the unnamed fallback. */
    sharedRun: row.sharedRunId
      ? await getSharedRunView({ tenantId, sharedRunId: row.sharedRunId, viewerCustomerId: customerId })
      : null,
  };
}

/**
 * `memberships` is every run; `myMembership` the active one a bill would use
 * (`activeId`), which the cart and booking previews read.
 */
export async function getAccountMemberships(tenantId, customerId, activeId) {
  const rows = await listRows(tenantId, customerId);
  const memberships = [];

  for (const row of rows) memberships.push(await describe(tenantId, customerId, row));

  return {
    memberships,
    myMembership: memberships.find((membership) => membership.id === activeId) || null,
  };
}
