/*
 * A customer's usable memberships as the POS counter needs them.
 */
import { getDb } from "../core/mongodb";
import { creditLeft, overdrawn, paidAmount } from "./membership-balance.js";
import { coveredProducts, itemUsageCounts, listActiveCustomerMemberships } from "./membership-discount";

async function shape(tenantId, membership) {
  /* What the plan covers, so the counter can offer it only where it can pay. */
  const covered = await coveredProducts(tenantId, membership);
  const maxUses = Math.max(0, Number(membership.maxUsesPerMembership || 0));
  const maxUsesPerItem = Math.max(0, Number(membership.maxUsesPerItem || 0));

  return {
    id: membership.id,
    planId: membership.planId,
    planName: membership.planName,
    groupName: membership.groupName || null,
    expiresAt: membership.expiresAt || null,
    discountPercent: Number(membership.discountPercent || 0),
    paid: paidAmount(membership),
    remaining: creditLeft(membership),
    overdrawn: overdrawn(membership),
    sharedRunId: membership.sharedRunId || null,
    isShared: Boolean(membership.sharedRunId),
    contributed: Number(membership.pricePaid || 0),
    coveredProductIds: covered ? covered.map((item) => String(item.id)) : null,
    maxUsesPerItem,
    itemUses: maxUsesPerItem ? await itemUsageCounts(getDb(), membership.id) : {},
    usesRemaining: maxUses ? Math.max(0, maxUses - Number(membership.usesCount || 0)) : null,
  };
}

export async function getCounterMemberships(tenantId, customerId) {
  const rows = await listActiveCustomerMemberships(tenantId, customerId);

  return Promise.all(rows.map((row) => shape(tenantId, row)));
}
