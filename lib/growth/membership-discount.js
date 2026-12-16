/*
 * What a member's plan takes off a bill: which lines are eligible, the usage
 * limits, and how much of a run's credit is left.
 */
import { getDb } from "../core/mongodb";
import { creditLeft, membershipPayable } from "./membership-balance.js";
import { capToBalance, findOverLimitLine, lineProductId } from "./membership-scope.js";

/**
 * Flip stale active memberships to 'expired'. Cheap single UPDATE,
 * safe to call on every read.
 */
export async function expireStaleMemberships(tenantId) {
  if (!tenantId) return;

  const db = getDb();

  await db.query(
    `
      UPDATE customer_memberships
      SET status = 'expired'
      WHERE "tenantId" = $1
        AND status = 'active'
        AND "expiresAt" IS NOT NULL
        AND "expiresAt" <= $2
    `,
    [tenantId, new Date().toISOString()],
  );
}

/**
 * The customer's active membership with its plan, or null.
 */
export async function listActiveCustomerMemberships(tenantId, customerId) {
  if (!tenantId || !customerId) return null;

  await expireStaleMemberships(tenantId);

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT
        m.id,
        m."customerId",
        m."planId",
        m."groupId",
        m."sharedRunId",
        m."startedAt",
        m."expiresAt",
        m."usesCount",
        m."pricePaid",
        m."amountPaid",
        m."discountReceived",
        m."discountSaved",
        m."walletUsed",
        m."totalSpend",
        p.name AS "planName",
        p."discountPercent",
        p.price AS "planPrice",
        p."maxUsesPerMembership",
        p."maxUsesPerItem",
        p."applicableProductIds",
        p."applicableCategoryIds",
        p.benefits,
        g.name AS "groupName"
      FROM customer_memberships m
      JOIN membership_plans p ON p.id = m."planId"
      LEFT JOIN membership_groups g ON g.id = m."groupId"
      WHERE m."tenantId" = $1
        AND m."customerId" = $2
        AND m.status = 'active'
      /* A run with credit left (or a free plan) before an empty one, and a
         running term before a renewal that hasn't started. */
      ORDER BY (m."pricePaid" <= 0 OR m."amountPaid" - m."discountReceived" > 0) DESC,
        (m."startedAt"::timestamptz <= NOW()) DESC,
        m."createdAt" DESC
    `,
    [tenantId, customerId],
  );

  return rows;
}

/** The one a bill uses: `membershipId` when given, else the first in line. */
export async function getActiveCustomerMembership(tenantId, customerId, membershipId = null) {
  const rows = await listActiveCustomerMemberships(tenantId, customerId);

  if (membershipId) return rows.find((row) => row.id === membershipId) || null;

  return rows[0] || null;
}

/**
 * The products a plan is limited to, or null when it covers everything.
 */
export async function coveredProducts(tenantId, plan) {
  const scopes = planScopes(plan);

  if (scopeIsGlobal(scopes)) return null;

  const { rows } = await getDb().query(
    `
      SELECT id, name FROM products
      WHERE "tenantId" = $1 AND (id = ANY($2::text[]) OR "categoryId" = ANY($3::text[]))
      ORDER BY name
    `,
    [tenantId, scopes.products, scopes.categories],
  );

  return rows;
}

/**
 * The membership-payable part of one order. `owed` is what is still to be
 * collected; the order carries what the plan covered when it was priced.
 */
export async function membershipPayableForOrder(order, owed, client) {
  const db = client || getDb();

  const { rows } = await db.query(
    `
      SELECT p."applicableProductIds", p."applicableCategoryIds"
      FROM customer_memberships m
      JOIN membership_plans p ON p.id = m."planId"
      WHERE m.id = $1
    `,
    [order.membershipId],
  );

  return membershipPayable({
    owed,
    subtotal: order.subtotal,
    eligibleAmount: order.membershipEligibleAmount,
    discount: order.membershipDiscount,
    restricted: rows[0] ? !scopeIsGlobal(planScopes(rows[0])) : false,
  });
}

/**
 * Load the applicable product/category id arrays from the plan as
 * plain string arrays (jsonb → JS).
 */
function planScopes(plan) {
  const products = Array.isArray(plan.applicableProductIds)
    ? plan.applicableProductIds.map(String)
    : [];
  const categories = Array.isArray(plan.applicableCategoryIds)
    ? plan.applicableCategoryIds.map(String)
    : [];

  return { products, categories };
}

/**
 * True when the plan scope is empty (applies to everything).
 */
function scopeIsGlobal(scopes) {
  return !scopes.products.length && !scopes.categories.length;
}

/**
 * Which items of an order/booking the plan applies to.
 *
 * items: [{ productId, categoryId?, qty, unitPrice }]
 * categoryId may also arrive pre-resolved as categoryName only -
 * product id scoping always works; category scoping needs the id.
 *
 * Returns the discounted subset (possibly empty).
 */
function eligibleItems(items, scopes) {
  const list = Array.isArray(items) ? items : [];

  if (scopeIsGlobal(scopes)) {
    return list;
  }

  return list.filter((item) => {
    const productId = String(item.productId || item.id || "");

    if (productId && scopes.products.includes(productId)) {
      return true;
    }

    const categoryId = String(item.categoryId || item.category?.id || "");

    if (categoryId && scopes.categories.includes(categoryId)) {
      return true;
    }

    return false;
  });
}

/*
 * Callers send product ids but not categories, so category scopes are matched
 * from the catalog here.
 */
async function withCategoryIds(db, tenantId, items, scopes) {
  const list = Array.isArray(items) ? items : [];

  if (!scopes.categories.length || !list.length) return list;

  const { rows } = await db.query(
    `
      SELECT id, "categoryId"
      FROM products
      WHERE "tenantId" = $1 AND id = ANY($2::text[])
    `,
    [tenantId, list.map(lineProductId).filter(Boolean)],
  );

  const byId = new Map(rows.map((row) => [String(row.id), String(row.categoryId || "")]));

  return list.map((item) => ({ ...item, categoryId: byId.get(lineProductId(item)) || "" }));
}

/**
 * Per-item usage counts already burned on this membership run.
 */
export async function itemUsageCounts(db, membershipId) {
  const { rows } = await db.query(
    `
      SELECT "itemsUsed"
      FROM membership_usages
      WHERE "membershipId" = $1
    `,
    [membershipId],
  );

  const counts = {};

  for (const row of rows) {
    const items = Array.isArray(row.itemsUsed) ? row.itemsUsed : [];

    for (const item of items) {
      const key = String(item.productId || item.id || "");
      const qty = Math.max(0, Math.floor(Number(item.qty || 0)));

      if (key && qty) {
        counts[key] = (counts[key] || 0) + qty;
      }
    }
  }

  return counts;
}

/**
 * Check limit headroom for a pending redemption.
 *
 * Returns { allowed, maxUses, reason }.
 */
async function checkUseLimits(db, plan, membership, items) {
  const maxPerMembership = Math.max(0, Math.floor(Number(plan.maxUsesPerMembership || 0)));

  if (maxPerMembership > 0) {
    const used = Math.max(0, Number(membership.usesCount || 0));

    if (used >= maxPerMembership) {
      return { allowed: false, reason: "Membership usage limit reached" };
    }
  }

  const maxPerItem = Math.max(0, Math.floor(Number(plan.maxUsesPerItem || 0)));

  if (maxPerItem > 0) {
    const scopes = planScopes(plan);

    const usedCounts = await itemUsageCounts(db, membership.id);

    const over = findOverLimitLine(eligibleItems(items, scopes), maxPerItem, usedCounts);

    if (over) {
      return {
        allowed: false,
        reason: `Usage limit reached for ${over.name || "an included item"}`,
      };
    }
  }

  return { allowed: true };
}

/*
 * The prepaid balance of a membership row, in the shape capToBalance reads.
 * `contributed` is the price, so an unpaid member is still capped (at nothing
 * paid) and never mistaken for a free, uncapped plan.
 */
function balanceOf(membership) {
  const contributed = Math.max(0, Number(membership.pricePaid || 0));

  return {
    isShared: Boolean(membership.sharedRunId),
    contributed,
    remaining: creditLeft(membership),
  };
}

/**
 * Discount value (₹) for an amount under the customer's active
 * membership. Returns { membership, discount } - discount 0 when the
 * customer has no active plan or the plan has no discount.
 */
export async function computeMembershipDiscount(tenantId, customerId, amount) {
  const membership = await getActiveCustomerMembership(tenantId, customerId);

  if (!membership) {
    return { membership: null, discount: 0 };
  }

  const percent = Math.min(100, Math.max(0, Number(membership.discountPercent || 0)));

  const base = Math.max(0, Number(amount || 0));

  let discount = Math.min(base, Math.round((base * percent) / 100));

  discount = capToBalance(discount, balanceOf(membership));

  return { membership, discount };
}

/**
 * Membership discount for a cart/order, honouring the plan's scope
 * (applicable products/categories) and usage limits.
 *
 * items: [{ productId, categoryId?, qty, unitPrice, name }]
 *
 * Returns { membership, discount, membershipId, usedItems, allowed, reason }.
 */
export async function computeScopedMembershipDiscount({ tenantId, customerId, items, membershipId = null }) {
  const membership = await getActiveCustomerMembership(tenantId, customerId, membershipId);

  if (!membership) {
    return { membership: null, discount: 0, membershipId: null, usedItems: [] };
  }

  const db = getDb();

  const { rows: planRows } = await db.query(
    `
      SELECT *
      FROM membership_plans
      WHERE id = $1
      LIMIT 1
    `,
    [membership.planId],
  );

  const plan = planRows[0];

  if (!plan) {
    return { membership: null, discount: 0, membershipId: null, usedItems: [] };
  }

  const scopes = planScopes(plan);

  const lines = await withCategoryIds(db, tenantId, items, scopes);

  const applicable = eligibleItems(lines, scopes);

  if (!applicable.length) {
    return { membership, discount: 0, membershipId: membership.id, usedItems: [] };
  }

  const limit = await checkUseLimits(db, plan, membership, lines);

  if (!limit.allowed) {
    return {
      membership,
      discount: 0,
      membershipId: membership.id,
      usedItems: [],
      reason: limit.reason,
    };
  }

  const percent = Math.min(100, Math.max(0, Number(plan.discountPercent || 0)));

  const base = applicable.reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Math.max(1, Math.floor(Number(item.qty || 1))),
    0,
  );

  let discount = Math.min(base, Math.round((base * percent) / 100));

  /* Never more than the prepaid balance still left. */
  discount = capToBalance(discount, balanceOf(membership));

  return {
    membership,
    discount,
    membershipId: membership.id,
    usedItems: applicable.map((item) => ({
      productId: String(item.productId || item.id || ""),
      name: String(item.name || ""),
      qty: Math.max(1, Math.floor(Number(item.qty || 1))),
      amount: Number(item.unitPrice || 0) * Math.max(1, Math.floor(Number(item.qty || 1))),
    })),
  };
}

/**
 * Resolve the membership discount for an order/booking with explicit
 * customer consent - the storefront and the business POS both ask the
 * member/owner whether to deduct from the membership balance instead
 * of silently applying it.
 *
 * applyMembership:
 *   true  → full scope-aware computation; when a discount applies we
 *           also return the eligible-item snapshot so order details
 *           can show exactly which products were discounted.
 *   false → the member declined: recorded as "membershipApplied:
 *           false" so the payment details can show "Membership not
 *           applied" instead of silently skipping.
 *
 * Returns:
 *   { membershipApplied, membershipDiscount, membershipPlanId,
 *     membershipId, membershipItems, membershipEligibleAmount }
 */
export async function applyMembershipDiscount({
  tenantId,
  customerId,
  items,
  applyMembership = false,
  /* The counter's pick among several; without one the first in line is used. */
  membershipId = null,
}) {
  const membership = await getActiveCustomerMembership(tenantId, customerId, membershipId);

  const empty = {
    membershipDiscount: 0,
    membershipPlanId: null,
    membershipId: null,
    membershipItems: [],
    membershipEligibleAmount: 0,
  };

  if (!membership) {
    return { membershipApplied: null, ...empty };
  }

  if (!applyMembership) {
    return { membershipApplied: false, ...empty };
  }

  const result = await computeScopedMembershipDiscount({
    tenantId,
    customerId,
    items,
    membershipId,
  });

  const usedItems = Array.isArray(result.usedItems) ? result.usedItems : [];

  const eligibleAmount = usedItems.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0,
  );

  return {
    membershipApplied: true,
    membershipDiscount: Math.max(0, Number(result.discount || 0)),
    membershipPlanId: result.membership ? result.membership.planId : null,
    membershipId: result.membership ? result.membership.id : null,
    membershipItems: usedItems,
    membershipEligibleAmount: eligibleAmount,
  };
}

/**
 * Unspent allowance on a membership run: amountPaid − discountReceived.
 * Returns 0 for an unknown membership rather than guessing.
 *
 * `client` runs the read on a caller's transaction instead of the pool.
 * The figure is the cap on a credit draw, so a caller that is about to move
 * the money must read it through the same transaction that moves it -
 * a pool read races another order settling the same run.
 */
export async function getMembershipAllowance(membershipId, client) {
  if (!membershipId) return 0;

  const db = client || getDb();

  const { rows } = await db.query(
    `
      SELECT "amountPaid", "discountReceived"
      FROM customer_memberships
      WHERE id = $1
      LIMIT 1
    `,
    [membershipId],
  );

  return rows[0] ? creditLeft(rows[0]) : 0;
}
