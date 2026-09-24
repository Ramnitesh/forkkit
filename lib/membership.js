import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "./mongodb";
import { applyWalletTransaction } from "./wallet";

/* =========================================================
   MEMBERSHIP ENGINE

   Paid customer memberships: the business defines plans
   (price + duration + discount % + benefits + usage limits +
   applicable products/categories), customers join by paying
   (wallet or counter payment), and members get their plan's
   discount on eligible orders, services and bookings.

   A membership is active while:
     status = 'active'
     AND (expiresAt IS NULL OR expiresAt > now)

   Every redeemed benefit is written to membership_usages and
   rolled up onto customer_memberships, so each customer's
   membership is tracked completely separately — even when
   many customers share the same plan.
========================================================= */

/**
 * Flip stale active memberships to 'expired'. Cheap single UPDATE,
 * safe to call on every read.
 */
export async function expireStaleMemberships(tenantId) {
  if (!tenantId) return;

  await ensureSchema();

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
export async function getActiveCustomerMembership(tenantId, customerId) {
  if (!tenantId || !customerId) return null;

  await expireStaleMemberships(tenantId);

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT
        m.id,
        m."customerId",
        m."planId",
        m."startedAt",
        m."expiresAt",
        m."usesCount",
        p.name AS "planName",
        p."discountPercent",
        p.price AS "planPrice",
        p."maxUsesPerMembership",
        p.benefits
      FROM customer_memberships m
      JOIN membership_plans p ON p.id = m."planId"
      WHERE m."tenantId" = $1
        AND m."customerId" = $2
        AND m.status = 'active'
      ORDER BY m."createdAt" DESC
      LIMIT 1
    `,
    [tenantId, customerId],
  );

  return rows[0] || null;
}

/* =========================================================
   PLAN SCOPE + LIMITS
========================================================= */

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
 * categoryId may also arrive pre-resolved as categoryName only —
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

/**
 * Per-item usage counts already burned on this membership run.
 */
async function itemUsageCounts(db, membershipId) {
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

    for (const item of eligibleItems(items, scopes)) {
      const key = String(item.productId || item.id || "");

      const already = usedCounts[key] || 0;

      if (already + Math.max(1, Math.floor(Number(item.qty || 1))) > maxPerItem) {
        return {
          allowed: false,
          reason: `Usage limit reached for ${item.name || "an included item"}`,
        };
      }
    }
  }

  return { allowed: true };
}

/**
 * Discount value (₹) for an amount under the customer's active
 * membership. Returns { membership, discount } — discount 0 when the
 * customer has no active plan or the plan has no discount.
 */
export async function computeMembershipDiscount(tenantId, customerId, amount) {
  const membership = await getActiveCustomerMembership(tenantId, customerId);

  if (!membership) {
    return { membership: null, discount: 0 };
  }

  const percent = Math.min(100, Math.max(0, Number(membership.discountPercent || 0)));

  const base = Math.max(0, Number(amount || 0));

  const discount = Math.min(base, Math.round((base * percent) / 100));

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
export async function computeScopedMembershipDiscount({ tenantId, customerId, items }) {
  const membership = await getActiveCustomerMembership(tenantId, customerId);

  if (!membership) {
    return { membership: null, discount: 0, membershipId: null, usedItems: [] };
  }

  await ensureSchema();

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

  const applicable = eligibleItems(items, scopes);

  if (!applicable.length) {
    return { membership, discount: 0, membershipId: membership.id, usedItems: [] };
  }

  const limit = await checkUseLimits(db, plan, membership, items);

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

  const discount = Math.min(base, Math.round((base * percent) / 100));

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

/* =========================================================
   USAGE RECORDING
========================================================= */

/**
 * Append the usage ledger row and roll the numbers onto the
 * membership run. Called after an order/booking is written.
 *
 * payload: { membershipId, customerId, planId, orderId, type,
 *            itemsUsed, discountAmount, walletUsed, totalAmount }
 */
export async function recordMembershipUsage({
  tenantId,
  membershipId,
  customerId,
  planId,
  orderId,
  type = "order",
  itemsUsed = [],
  discountAmount = 0,
  walletUsed = 0,
  totalAmount = 0,
}) {
  await ensureSchema();

  const db = getDb();

  const discount = Math.max(0, Number(discountAmount || 0));

  const wallet = Math.max(0, Number(walletUsed || 0));

  const total = Math.max(0, Number(totalAmount || 0));

  const now = new Date().toISOString();

  const usageId = uuid();

  await db.query(
    `
      INSERT INTO membership_usages (
        id,
        "tenantId",
        "membershipId",
        "customerId",
        "planId",
        "orderId",
        type,
        "itemsUsed",
        "discountAmount",
        "walletUsed",
        "amountPaid",
        "totalAmount",
        "createdAt"
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, 0, $11, $12)
    `,
    [
      usageId,
      tenantId,
      membershipId,
      customerId,
      planId,
      orderId || null,
      type === "booking" ? "booking" : "order",
      JSON.stringify(Array.isArray(itemsUsed) ? itemsUsed : []),
      discount,
      wallet,
      total,
      now,
    ],
  );

  /* Per-item counters for maxUsesPerItem. */
  const itemCounts = {};

  for (const item of Array.isArray(itemsUsed) ? itemsUsed : []) {
    const key = String(item.productId || item.id || "");
    const qty = Math.max(1, Math.floor(Number(item.qty || 1)));

    if (key) {
      itemCounts[key] = (itemCounts[key] || 0) + qty;
    }
  }

  /*
   * Merge the item counters into the run's map in JS — jsonb ||
   * replaces keys instead of adding, so counts must be summed here.
   */
  const { rows: currentRows } = await db.query(
    `
      SELECT "itemUses"
      FROM customer_memberships
      WHERE id = $1
      LIMIT 1
    `,
    [membershipId],
  );

  const existingUses =
    currentRows[0] && typeof currentRows[0].itemUses === "object"
      ? currentRows[0].itemUses
      : {};

  const mergedUses = { ...existingUses };

  for (const [key, qty] of Object.entries(itemCounts)) {
    mergedUses[key] = (Number(mergedUses[key]) || 0) + qty;
  }

  await db.query(
    `
      UPDATE customer_memberships
      SET
        "usesCount" = "usesCount" + 1,
        "discountReceived" = "discountReceived" + $2,
        "walletUsed" = "walletUsed" + $3,
        "totalSpend" = "totalSpend" + $4,
        "itemUses" = $5::jsonb
      WHERE id = $1
    `,
    [
      membershipId,
      discount,
      wallet,
      total,
      JSON.stringify(mergedUses),
    ],
  );

  return usageId;
}

/**
 * Roll back a usage row when the order/booking is cancelled, so the
 * customer does not lose a use or keep inflated spend numbers.
 */
export async function reverseMembershipUsage(tenantId, orderId) {
  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT
        u.id,
        u."membershipId",
        u."discountAmount",
        u."walletUsed",
        u."totalAmount",
        u."itemsUsed"
      FROM membership_usages u
      WHERE u."tenantId" = $1
        AND u."orderId" = $2
    `,
    [tenantId, orderId],
  );

  for (const usage of rows) {
    const itemCounts = {};

    for (const item of Array.isArray(usage.itemsUsed) ? usage.itemsUsed : []) {
      const key = String(item.productId || item.id || "");
      const qty = Math.max(1, Math.floor(Number(item.qty || 1)));

      if (key) {
        itemCounts[key] = (itemCounts[key] || 0) + qty;
      }
    }

    /*
     * Subtract the usage's item counts from the run's map in JS so the
     * per-item limit is restored exactly.
     */
    const { rows: currentRows } = await db.query(
      `
        SELECT "itemUses"
        FROM customer_memberships
        WHERE id = $1
        LIMIT 1
      `,
      [usage.membershipId],
    );

    const existingUses =
      currentRows[0] && typeof currentRows[0].itemUses === "object"
        ? currentRows[0].itemUses
        : {};

    const mergedUses = { ...existingUses };

    for (const [key, qty] of Object.entries(itemCounts)) {
      const remaining = (Number(mergedUses[key]) || 0) - qty;

      if (remaining > 0) {
        mergedUses[key] = remaining;
      } else {
        delete mergedUses[key];
      }
    }

    await db.query(
      `
        UPDATE customer_memberships
        SET
          "usesCount" = GREATEST(0, "usesCount" - 1),
          "discountReceived" = GREATEST(0, "discountReceived" - $2),
          "walletUsed" = GREATEST(0, "walletUsed" - $3),
          "totalSpend" = GREATEST(0, "totalSpend" - $4),
          "itemUses" = $5::jsonb
        WHERE id = $1
      `,
      [
        usage.membershipId,
        Number(usage.discountAmount || 0),
        Number(usage.walletUsed || 0),
        Number(usage.totalAmount || 0),
        JSON.stringify(mergedUses),
      ],
    );

    await db.query(`DELETE FROM membership_usages WHERE id = $1`, [usage.id]);
  }

  return rows.length;
}

/* =========================================================
   ENROLLMENT
========================================================= */

/**
 * Enroll a customer into a plan.
 *
 * paymentType:
 *   - 'wallet' → debits the customer's wallet (fails on low balance)
 *   - 'manual' → owner records an off-app payment
 *
 * Renewal: if the customer already has an active membership on the
 * same plan, the new run starts when the current one ends instead of
 * today (no lost days).
 *
 * When the plan grants a walletCredit, the amount is credited to the
 * customer's wallet after a successful join.
 *
 * Returns { ok, membership } or { ok: false, error }.
 */
export async function enrollCustomerInPlan({
  tenantId,
  customerId,
  planId,
  paymentType = "manual",
  createdBy = null,
  groupId = null,
}) {
  if (!tenantId || !customerId || !planId) {
    return { ok: false, error: "Missing enrollment details" };
  }

  await expireStaleMemberships(tenantId);

  const db = getDb();

  const { rows: planRows } = await db.query(
    `
      SELECT id, name, price, "durationDays", "discountPercent", "isActive",
             "walletCredit", "maxUsesPerMembership", "maxUsesPerItem", benefits
      FROM membership_plans
      WHERE id = $1 AND "tenantId" = $2
      LIMIT 1
    `,
    [planId, tenantId],
  );

  const plan = planRows[0];

  if (!plan) {
    return { ok: false, error: "Membership plan not found" };
  }

  if (!plan.isActive) {
    return { ok: false, error: "This membership plan is not available" };
  }

  const { rows: customerRows } = await db.query(
    `
      SELECT id, name FROM customers
      WHERE id = $1 AND "tenantId" = $2 AND "isActive" = true
      LIMIT 1
    `,
    [customerId, tenantId],
  );

  if (!customerRows[0]) {
    return { ok: false, error: "Customer not found" };
  }

  const price = Math.max(0, Number(plan.price || 0));

  const type = paymentType === "wallet" ? "wallet" : "manual";

  /*
   * Wallet payment first — nothing is created if the balance is short.
   */
  if (type === "wallet" && price > 0) {
    const result = await applyWalletTransaction({
      tenantId,
      customerId,
      type: "debit",
      amount: price,
      reason: `Membership — ${plan.name}`,
    });

    if (!result.ok) {
      return { ok: false, error: result.error || "Wallet payment failed" };
    }
  }

  /*
   * Renewal stacking: start after an existing run of the same plan.
   */
  const { rows: currentRows } = await db.query(
    `
      SELECT "expiresAt"
      FROM customer_memberships
      WHERE "tenantId" = $1
        AND "customerId" = $2
        AND "planId" = $3
        AND status = 'active'
        AND "expiresAt" IS NOT NULL
      ORDER BY "expiresAt" DESC
      LIMIT 1
    `,
    [tenantId, customerId, planId],
  );

  const now = new Date();

  let startedAt = now;

  const previous = currentRows[0]?.expiresAt
    ? new Date(currentRows[0].expiresAt)
    : null;

  if (previous && !Number.isNaN(previous.getTime()) && previous > now) {
    startedAt = previous;
  }

  const durationDays = Number(plan.durationDays || 0);

  let expiresAt = null;

  if (durationDays > 0) {
    expiresAt = new Date(startedAt);

    expiresAt.setDate(expiresAt.getDate() + durationDays);
  }

  const membershipId = uuid();

  await db.query(
    `
      INSERT INTO customer_memberships (
        id,
        "tenantId",
        "customerId",
        "planId",
        "groupId",
        status,
        "pricePaid",
        "amountPaid",
        "paymentType",
        "startedAt",
        "expiresAt",
        "createdBy",
        "createdAt"
      )
      VALUES ($1, $2, $3, $4, $5, 'active', $6, $6, $7, $8, $9, $10, $11)
    `,
    [
      membershipId,
      tenantId,
      customerId,
      planId,
      groupId,
      price,
      type,
      startedAt.toISOString(),
      expiresAt ? expiresAt.toISOString() : null,
      createdBy,
      now.toISOString(),
    ],
  );

  /*
   * Plan wallet credit — a join bonus credited once per enrollment.
   */
  const walletCredit = Math.max(0, Number(plan.walletCredit || 0));

  if (walletCredit > 0) {
    await applyWalletTransaction({
      tenantId,
      customerId,
      type: "credit",
      amount: walletCredit,
      reason: `Membership benefit — ${plan.name}`,
    });
  }

  return {
    ok: true,
    membership: {
      id: membershipId,
      planId,
      planName: plan.name,
      startedAt: startedAt.toISOString(),
      expiresAt: expiresAt ? expiresAt.toISOString() : null,
      pricePaid: price,
      paymentType: type,
      walletCredit,
    },
  };
}

/**
 * Cancel a membership (owner action). Wallet payments are NOT refunded
 * automatically — the owner can credit the wallet separately.
 */
export async function cancelMembership(tenantId, membershipId) {
  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      UPDATE customer_memberships
      SET status = 'cancelled'
      WHERE id = $1
        AND "tenantId" = $2
        AND status = 'active'
      RETURNING id
    `,
    [membershipId, tenantId],
  );

  return Boolean(rows[0]);
}

/**
 * History of one membership run: every purchase/renewal payment and
 * every redeemed benefit, newest first.
 */
export async function getMembershipUsageDetail(tenantId, membershipId) {
  await ensureSchema();

  const db = getDb();

  const { rows: membershipRows } = await db.query(
    `
      SELECT
        m.id,
        m.status,
        m."pricePaid",
        m."amountPaid",
        m."paymentType",
        m."startedAt",
        m."expiresAt",
        m."usesCount",
        m."discountReceived",
        m."walletUsed",
        m."totalSpend",
        m."itemUses",
        p.name AS "planName",
        p."discountPercent",
        c.name AS "customerName",
        c.phone AS "customerPhone"
      FROM customer_memberships m
      JOIN membership_plans p ON p.id = m."planId"
      JOIN customers c ON c.id = m."customerId"
      WHERE m.id = $1 AND m."tenantId" = $2
      LIMIT 1
    `,
    [membershipId, tenantId],
  );

  const membership = membershipRows[0];

  if (!membership) {
    return null;
  }

  const [usages, payments] = await Promise.all([
    db.query(
      `
        SELECT
          u.id,
          u."orderId",
          u.type,
          u."itemsUsed",
          u."discountAmount",
          u."walletUsed",
          u."totalAmount",
          u."createdAt"
        FROM membership_usages u
        WHERE u."membershipId" = $1
        ORDER BY u."createdAt" DESC
        LIMIT 100
      `,
      [membershipId],
    ),
    db.query(
      `
        SELECT type, amount, reason, "createdAt"
        FROM wallet_transactions
        WHERE "customerId" = (
          SELECT "customerId" FROM customer_memberships WHERE id = $1
        )
          AND (reason ILIKE 'Membership%' OR reason ILIKE 'Refund — order cancelled')
        ORDER BY "createdAt" DESC
        LIMIT 50
      `,
      [membershipId],
    ),
  ]);

  return {
    membership,
    usages: usages.rows,
    payments: payments.rows,
  };
}
