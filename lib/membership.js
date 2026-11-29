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
   membership is tracked completely separately - even when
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
        m."groupId",
        m."sharedRunId",
        m."startedAt",
        m."expiresAt",
        m."usesCount",
        m."pricePaid",
        m."discountReceived",
        m."discountSaved",
        m."walletUsed",
        m."totalSpend",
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

  /* Shared-run cap - never draw more than the funded share. */
  if (membership.sharedRunId) {
    const contributed = Math.max(0, Number(membership.pricePaid || 0));

    const used = Math.max(0, Number(membership.discountReceived || 0));

    discount = Math.min(discount, Math.max(0, contributed - used));
  }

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

  let discount = Math.min(base, Math.round((base * percent) / 100));

  /*
   * Shared-run cap: a member can never draw down more benefits than
   * the share they funded (pricePaid − discountReceived already used).
   */
  if (membership.sharedRunId) {
    const contributed = Math.max(0, Number(membership.pricePaid || 0));

    const used = Math.max(0, Number(membership.discountReceived || 0));

    discount = Math.min(discount, Math.max(0, contributed - used));
  }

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
}) {
  const membership = await getActiveCustomerMembership(tenantId, customerId);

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

/* =========================================================
   USAGE RECORDING
========================================================= */

/* =========================================================
   MEMBERSHIP CREDIT (the ring-fenced allowance)

   A membership is prepaid credit, not a coupon. The price the member
   paid funds an allowance (pricePaid) that is spent against the bills
   they make while the run is active. `discountReceived` is what has
   already been drawn; remaining = pricePaid − discountReceived.

   This allowance is deliberately NOT the customer's general wallet
   balance: it is a separate pot so that returning credit on a
   cancellation cannot mint general spendable cash.
   ========================================================= */

/**
 * Unspent allowance on a membership run: pricePaid − discountReceived.
 * Returns 0 for an unknown membership rather than guessing.
 *
 * `client` runs the read on a caller's transaction instead of the pool.
 * The figure is the cap on a credit draw, so a caller that is about to move
 * the money must read it through the same transaction that moves it -
 * a pool read races another order settling the same run.
 */
export async function getMembershipAllowance(membershipId, client) {
  if (!membershipId) return 0;

  await ensureSchema();

  const db = client || getDb();

  const { rows } = await db.query(
    `
      SELECT "pricePaid", "discountReceived"
      FROM customer_memberships
      WHERE id = $1
      LIMIT 1
    `,
    [membershipId],
  );

  if (!rows[0]) return 0;

  return Math.max(
    0,
    Number(rows[0].pricePaid || 0) - Number(rows[0].discountReceived || 0),
  );
}

/**
 * Draw up to `amount` of the run's allowance.
 *
 * The update is conditioned on the headroom in the same statement, so
 * two orders completing at once cannot both spend the same rupee:
 *
 *   UPDATE ... SET "discountReceived" = "discountReceived" + x
 *   WHERE id = $1 AND ("pricePaid" - "discountReceived") >= x
 *
 * Returns { ok, drawn, remaining } - drawn is 0 when the run has no
 * headroom left, which is a normal outcome, not an error.
 *
 * `client` runs the draw on a caller's transaction. The UPDATE's own
 * guard makes concurrent draws safe, but it says nothing about the
 * surrounding work: a draw committed on the pool while the order write it
 * belongs to rolls back spends real credit against a bill nobody paid.
 */
export async function drawMembershipCredit({
  membershipId,
  amount,
  client,
}) {
  const wanted = Math.max(0, Number(amount || 0));

  if (!membershipId || wanted <= 0) {
    return { ok: true, drawn: 0, remaining: 0 };
  }

  await ensureSchema();

  const db = client || getDb();

  const { rows } = await db.query(
    `
      UPDATE customer_memberships
      SET "discountReceived" = "discountReceived" + $2
      WHERE id = $1
        AND ("pricePaid" - "discountReceived") >= $2
      RETURNING
        "pricePaid",
        "discountReceived"
    `,
    [membershipId, wanted],
  );

  if (!rows[0]) {
    // No headroom. Report what is actually left so the caller can log
    // the shortfall rather than silently recording a full draw.
    return {
      ok: true,
      drawn: 0,
      remaining: await getMembershipAllowance(membershipId, db),
    };
  }

  return {
    ok: true,
    drawn: wanted,
    remaining: Math.max(
      0,
      Number(rows[0].pricePaid || 0) - Number(rows[0].discountReceived || 0),
    ),
  };
}

/**
 * Settle a membership against a completed order: append the usage
 * ledger row, draw the credit that paid the bill, and roll the numbers
 * onto the membership run.
 *
 * The draw is capped at the amount actually payable on the order
 * (totalAmount, which callers pass as the post-discount bill) and at
 * the run's remaining allowance. The DISCOUNT is recorded in full even
 * when the draw is clamped short - the discount was already granted on
 * the printed bill, so clamping its record would understate the
 * benefit the member received.
 *
 * payload: { membershipId, customerId, planId, orderId, type,
 *            itemsUsed, discountAmount, walletUsed, totalAmount,
 *            drawCap }
 *
 * `client` runs the whole settlement on a caller's transaction, so the
 * credit draw, the usage row and the run's counters commit or roll back
 * together with whatever else the caller is writing. Left off, it uses the
 * pool - correct for the completion path, which is its own statement, but
 * it makes this unsafe to call mid-transaction.
 *
 * Returns { usageId, balanceDraw } or null when there is nothing at
 * all to record.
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
  drawCap,
  client,
}) {
  await ensureSchema();

  const db = client || getDb();

  const discount = Math.max(0, Number(discountAmount || 0));

  const wallet = Math.max(0, Number(walletUsed || 0));

  const total = Math.max(0, Number(totalAmount || 0));

  /*
   * Ceiling on the credit draw, independent of the bill.
   *
   * `totalAmount` drives the run's lifetime counters and must stay the
   * whole bill, but the draw must not exceed what is still OUTSTANDING -
   * a bill part-settled from the general wallet would otherwise have its
   * credit drawn twice over. Defaults to the bill, which is what the
   * completion path wants.
   */
  const cap = Math.max(0, Number(drawCap ?? total));

  /*
   * The membership must exist - without a run there is no allowance to
   * draw from and no counters to roll onto.
   */
  const { rows: membershipRows } = await db.query(
    `
      SELECT "pricePaid", "discountReceived"
      FROM customer_memberships
      WHERE id = $1
      LIMIT 1
    `,
    [membershipId],
  );

  const membership = membershipRows[0];

  if (!membership) {
    return null;
  }

  /*
   * Deferred-deduction clamp - settlement happens at completion, after
   * other completed orders may already have drawn this run down. The
   * draw is capped at the remaining allowance (pricePaid −
   * discountReceived) so the balance never goes negative, and at the
   * bill itself so credit is never taken for more than was owed.
   */
  const available = Math.max(
    0,
    Number(membership.pricePaid || 0) - Number(membership.discountReceived || 0),
  );

  const { drawn: balanceDraw } = await drawMembershipCredit({
    membershipId,
    amount: Math.min(cap, available),
    client: db,
  });

  /*
   * Nothing to record only when the run gained neither credit nor
   * benefit. A short draw (allowance exhausted) with a real discount
   * still gets a usage row, so the member's benefit and per-item limits
   * stay accurate.
   */
  if (balanceDraw <= 0 && discount <= 0) {
    return null;
  }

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
        "balanceDraw",
        "walletUsed",
        "amountPaid",
        "totalAmount",
        "createdAt"
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, 0, $12, $13)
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
      balanceDraw,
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
   * Merge the item counters into the run's map in JS - jsonb ||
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

  /*
   * discountReceived was already advanced by drawMembershipCredit, so
   * it is deliberately absent here - adding it again would double-spend
   * the allowance. This statement owns the benefit and the counters.
   */
  await db.query(
    `
      UPDATE customer_memberships
      SET
        "usesCount" = "usesCount" + 1,
        "discountSaved" = "discountSaved" + $2,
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

  return { usageId, balanceDraw };
}

/**
 * Roll back a usage row when a completed order is reopened or
 * cancelled, so the customer keeps neither a spent use nor inflated
 * spend numbers.
 *
 * The credit drawn at completion is returned to the run's allowance
 * here. The MONEY itself is not moved: the order's own refund path
 * returns it to the pot it came from (general wallet vs membership
 * allowance), and this function only unwinds the membership's books.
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
        u."balanceDraw",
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
          "discountSaved" = GREATEST(0, "discountSaved" - $3),
          "walletUsed" = GREATEST(0, "walletUsed" - $4),
          "totalSpend" = GREATEST(0, "totalSpend" - $5),
          "itemUses" = $6::jsonb
        WHERE id = $1
      `,
      [
        usage.membershipId,
        Number(usage.balanceDraw || 0),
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
  amount = null,
  sharedRunId = null,
  idempotencyKey = null,
}) {
  if (!tenantId || !customerId || !planId) {
    return { ok: false, error: "Missing enrollment details" };
  }

  await ensureSchema();
  await expireStaleMemberships(tenantId);

  const key = idempotencyKey
    ? String(idempotencyKey).trim().slice(0, 200)
    : null;

  const db = getDb();
  const client = await db.connect();

  const shapeExisting = (row) => ({
    ok: true,
    duplicate: true,
    membership: {
      id: row.id,
      planId: row.planId,
      planName: row.planName,
      startedAt: row.startedAt,
      expiresAt: row.expiresAt || null,
      pricePaid: Number(row.pricePaid || 0),
      paymentType: row.paymentType,
      walletCredit: Number(row.walletCredit || 0),
    },
  });

  const findExisting = async (executor) => {
    const { rows } = await executor.query(
      `
        SELECT m.id, m."planId", p.name AS "planName", m."startedAt",
               m."expiresAt", m."pricePaid", m."paymentType", p."walletCredit"
        FROM customer_memberships m
        JOIN membership_plans p ON p.id = m."planId"
        WHERE m."tenantId" = $1 AND m."idempotencyKey" = $2
        ORDER BY m."createdAt" DESC
        LIMIT 1
      `,
      [tenantId, key],
    );

    return rows[0] ? shapeExisting(rows[0]) : null;
  };

  const isConflict = (error) =>
    error?.code === "23505" &&
    (error?.constraint === "customer_memberships_idempotency_key_idx" ||
      String(error?.message || "").includes("idempotency_key"));

  try {
    await client.query("BEGIN");

    if (key) {
      const existing = await findExisting(client);

      if (existing) {
        await client.query("COMMIT");
        return existing;
      }
    }

    const { rows: planRows } = await client.query(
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
      await client.query("ROLLBACK");
      return { ok: false, error: "Membership plan not found" };
    }

    if (!plan.isActive) {
      await client.query("ROLLBACK");
      return { ok: false, error: "This membership plan is not available" };
    }

    const { rows: customerRows } = await client.query(
      `
        SELECT id, name FROM customers
        WHERE id = $1 AND "tenantId" = $2 AND "isActive" = true
        LIMIT 1
      `,
      [customerId, tenantId],
    );

    if (!customerRows[0]) {
      await client.query("ROLLBACK");
      return { ok: false, error: "Customer not found" };
    }

    const price = Math.max(
      0,
      Number(amount != null ? amount : plan.price || 0),
    );
    const type = paymentType === "wallet" ? "wallet" : "manual";

    if (type === "wallet" && price > 0) {
      const result = await applyWalletTransaction({
        tenantId,
        customerId,
        type: "debit",
        amount: price,
        reason: `Membership - ${plan.name}`,
        db: client,
      });

      if (!result.ok) {
        await client.query("ROLLBACK");
        return { ok: false, error: result.error || "Wallet payment failed" };
      }
    }

    const { rows: currentRows } = await client.query(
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

    await client.query(
      `
        INSERT INTO customer_memberships (
          id,
          "tenantId",
          "customerId",
          "planId",
          "groupId",
          "sharedRunId",
          status,
          "pricePaid",
          "amountPaid",
          "paymentType",
          "startedAt",
          "expiresAt",
          "createdBy",
          "createdAt",
          "idempotencyKey"
        )
        VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, $7, $8, $9, $10, $11, $12, $13)
      `,
      [
        membershipId,
        tenantId,
        customerId,
        planId,
        groupId,
        sharedRunId || null,
        price,
        type,
        startedAt.toISOString(),
        expiresAt ? expiresAt.toISOString() : null,
        createdBy,
        now.toISOString(),
        key,
      ],
    );

    const walletCredit = Math.max(0, Number(plan.walletCredit || 0));

    if (walletCredit > 0) {
      await applyWalletTransaction({
        tenantId,
        customerId,
        type: "credit",
        amount: walletCredit,
        reason: `Membership benefit - ${plan.name}`,
        db: client,
      });
    }

    await client.query("COMMIT");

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
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});

    if (key && isConflict(error)) {
      const existing = await findExisting(db);

      if (existing) return existing;
    }

    return { ok: false, error: error?.message || "Enrollment failed" };
  } finally {
    client.release();
  }
}

export async function cleanupDuplicateEnrollments(tenantId) {
  if (!tenantId) return 0;

  const db = getDb();

  const { rows } = await db.query(
    `
      WITH candidates AS (
        SELECT
          id,
          "customerId",
          "planId",
          "pricePaid",
          "paymentType",
          "startedAt"::timestamptz AS started_at,
          ROW_NUMBER() OVER (
            PARTITION BY "customerId", "planId"
            ORDER BY "startedAt"::timestamptz ASC, "createdAt"::timestamptz ASC, id ASC
          ) AS rn,
          MIN("startedAt"::timestamptz) OVER (
            PARTITION BY "customerId", "planId"
          ) AS first_start
        FROM customer_memberships
        WHERE "tenantId" = $1
          AND status = 'active'
          AND "sharedRunId" IS NULL
          AND "idempotencyKey" IS NULL
          AND "createdAt"::timestamptz >= NOW() - INTERVAL '10 minutes'
      )
      SELECT c.id, c."customerId", c."pricePaid", c."paymentType",
             p.name AS "planName", p."walletCredit"
      FROM candidates c
      JOIN membership_plans p ON p.id = c."planId"
      WHERE c.rn > 1
        AND c.started_at <= c.first_start + INTERVAL '5 minutes'
    `,
    [tenantId],
  );

  let removed = 0;

  for (const row of rows) {
    const { rows: safeRows } = await db.query(
      `
        SELECT
          NOT EXISTS (
            SELECT 1 FROM membership_usages WHERE "membershipId" = $1
          ) AS no_usage,
          NOT EXISTS (
            SELECT 1 FROM orders WHERE "membershipId" = $1
          ) AS no_order
      `,
      [row.id],
    );

    if (!safeRows[0]?.no_usage || !safeRows[0]?.no_order) continue;

    const price = Number(row.pricePaid || 0);
    const walletCredit = Number(row.walletCredit || 0);

    if (row.paymentType === "wallet" && price > 0) {
      await applyWalletTransaction({
        tenantId,
        customerId: row.customerId,
        type: "credit",
        amount: price,
        reason: `Duplicate enrollment refund - ${row.planName}`,
      });
    }

    if (walletCredit > 0) {
      await applyWalletTransaction({
        tenantId,
        customerId: row.customerId,
        type: "debit",
        amount: walletCredit,
        reason: `Duplicate membership benefit reversed - ${row.planName}`,
        allowNegative: true,
      });
    }

    await db.query(
      `DELETE FROM customer_memberships WHERE id = $1 AND "tenantId" = $2`,
      [row.id, tenantId],
    );

    removed += 1;
  }

  return removed;
}

/* =========================================================
   SHARED (GROUP-FUNDED) MEMBERSHIPS

   One membership worth the plan price, funded by several
   customers who each chip in their own amount. Every member
   gets their own customer_memberships row ("share") on the
   same sharedRunId + groupId, pricePaid = their contribution.
   Benefits they redeem draw down THEIR remaining balance
   (pricePaid − discountReceived), never someone else's.
========================================================= */

/**
 * Create ONE shared membership run funded by several customers.
 *
 * contributions: [{ customerId, amount, paymentType }]
 *   - amount: ₹ this customer contributes toward the plan price.
 *   - paymentType: 'wallet' → debits that customer's wallet;
 *     'manual' → owner records an off-app payment.
 *
 * Rules:
 *   - Σ amounts must be > 0 and must not exceed the plan price
 *     (partial funding is allowed; shares can be topped up later).
 *   - All-or-nothing: membership rows + wallet debits commit
 *     together, so a failed wallet payment leaves nothing behind.
 *
 * Returns { ok, runId, groupId, memberIds } or { ok: false, error }.
 */
export async function createSharedRun({
  tenantId,
  planId,
  contributions = [],
  createdBy = null,
  groupId = null,
  groupName = null,
  groupDescription = null,
}) {
  if (!tenantId || !planId) {
    return { ok: false, error: "Missing plan details" };
  }

  const entries = [];

  for (const c of Array.isArray(contributions) ? contributions : []) {
    const customerId = String(c?.customerId || "").trim();

    const amount = Math.max(0, Number(c?.amount || 0));

    if (!customerId || amount <= 0) continue;

    const existing = entries.find((e) => e.customerId === customerId);

    if (existing) {
      existing.amount += amount;

      if (c?.paymentType === "wallet") existing.paymentType = "wallet";
    } else {
      entries.push({
        customerId,
        amount,
        paymentType: c?.paymentType === "wallet" ? "wallet" : "manual",
      });
    }
  }

  const funded = entries.reduce((sum, e) => sum + e.amount, 0);

  if (!entries.length || funded <= 0) {
    return { ok: false, error: "Add at least one contribution" };
  }

  await ensureSchema();

  const db = getDb();

  const { rows: planRows } = await db.query(
    `
      SELECT id, name, price, "durationDays", "isActive", "walletCredit"
      FROM membership_plans
      WHERE id = $1 AND "tenantId" = $2
      LIMIT 1
    `,
    [planId, tenantId],
  );

  const plan = planRows[0];

  if (!plan) return { ok: false, error: "Membership plan not found" };

  if (!plan.isActive) {
    return { ok: false, error: "This membership plan is not available" };
  }

  const price = Math.max(0, Number(plan.price || 0));

  if (price > 0 && funded > price) {
    return { ok: false, error: "Contributions exceed the plan price" };
  }

  const { rows: customerRows } = await db.query(
    `
      SELECT id
      FROM customers
      WHERE id = ANY($1::text[]) AND "tenantId" = $2 AND "isActive" = true
    `,
    [entries.map((e) => e.customerId), tenantId],
  );

  const validIds = new Set(customerRows.map((r) => r.id));

  if (entries.some((e) => !validIds.has(e.customerId))) {
    return { ok: false, error: "One or more customers were not found" };
  }

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    let useGroupId = null;

    if (groupId) {
      const { rows: groupRows } = await client.query(
        `
          SELECT id, "planId"
          FROM membership_groups
          WHERE id = $1 AND "tenantId" = $2
          LIMIT 1
        `,
        [groupId, tenantId],
      );

      const group = groupRows[0];

      if (!group) {
        await client.query("ROLLBACK");
        return { ok: false, error: "Membership group not found" };
      }

      if (group.planId && group.planId !== planId) {
        await client.query("ROLLBACK");
        return { ok: false, error: "Group belongs to a different plan" };
      }

      useGroupId = group.id;

      await client.query(
        `
          UPDATE membership_groups
          SET "isShared" = true, "planId" = COALESCE("planId", $1)
          WHERE id = $2
        `,
        [planId, group.id],
      );
    } else {
      const newGroupId = uuid();

      await client.query(
        `
          INSERT INTO membership_groups (
            id, "tenantId", name, description, "planId", "isShared", "createdAt"
          )
          VALUES ($1, $2, $3, $4, $5, true, $6)
        `,
        [
          newGroupId,
          tenantId,
          String(groupName || plan.name).trim() || "Shared membership",
          groupDescription ? String(groupDescription).trim() : null,
          planId,
          new Date().toISOString(),
        ],
      );

      useGroupId = newGroupId;
    }

    const runId = uuid();

    const now = new Date();

    const durationDays = Number(plan.durationDays || 0);

    let expiresAt = null;

    if (durationDays > 0) {
      expiresAt = new Date(now);

      expiresAt.setDate(expiresAt.getDate() + durationDays);
    }

    const memberIds = [];

    const walletCredit = Math.max(0, Number(plan.walletCredit || 0));

    for (const entry of entries) {
      const { customerId, amount, paymentType } = entry;

      /* Wallet payment first - the run fails if any balance is short. */
      if (paymentType === "wallet" && amount > 0) {
        const result = await applyWalletTransaction({
          tenantId,
          customerId,
          type: "debit",
          amount,
          reason: `Membership share - ${plan.name}`,
          db: client,
        });

        if (!result.ok) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: `Wallet payment failed for a member: ${result.error}`,
          };
        }
      }

      const membershipId = uuid();

      await client.query(
        `
          INSERT INTO customer_memberships (
            id, "tenantId", "customerId", "planId", "groupId", "sharedRunId",
            status, "pricePaid", "amountPaid", "paymentType",
            "startedAt", "expiresAt", "createdBy", "createdAt"
          )
          VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, $7, $8, $9, $10, $11, $12)
        `,
        [
          membershipId,
          tenantId,
          customerId,
          planId,
          useGroupId,
          runId,
          amount,
          paymentType,
          now.toISOString(),
          expiresAt ? expiresAt.toISOString() : null,
          createdBy,
          now.toISOString(),
        ],
      );

      await client.query(
        `
          INSERT INTO membership_group_members ("groupId", "customerId", "createdAt")
          VALUES ($1, $2, $3)
          ON CONFLICT ("groupId", "customerId") DO NOTHING
        `,
        [useGroupId, customerId, now.toISOString()],
      );

      /* Join bonus - one wallet credit per contributing member. */
      if (walletCredit > 0) {
        await applyWalletTransaction({
          tenantId,
          customerId,
          type: "credit",
          amount: walletCredit,
          reason: `Membership benefit - ${plan.name}`,
          db: client,
        });
      }

      memberIds.push(membershipId);
    }

    await client.query("COMMIT");

    return { ok: true, runId, groupId: useGroupId, memberIds };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/**
 * Renew a shared run: every contributor gets a fresh cohort row on a
 * new sharedRunId, keeping their previous contribution amounts. The
 * old cohort falls out of the active-membership lookup once its
 * expiresAt passes (existing rows expire naturally).
 */
export async function renewSharedRun({ tenantId, runId, createdBy = null }) {
  if (!tenantId || !runId) {
    return { ok: false, error: "Missing run details" };
  }

  await ensureSchema();

  const db = getDb();

  const { rows: runRows } = await db.query(
    `
      SELECT
        m."planId",
        m."groupId",
        m."pricePaid",
        m."paymentType",
        p.name,
        p."walletCredit",
        p."durationDays"
      FROM customer_memberships m
      JOIN membership_plans p ON p.id = m."planId"
      WHERE m."tenantId" = $1 AND m."sharedRunId" = $2
      LIMIT 1
    `,
    [tenantId, runId],
  );

  const run = runRows[0];

  if (!run) return { ok: false, error: "Shared membership run not found" };

  const members = [];

  const { rows: memberRows } = await db.query(
    `
      SELECT "customerId", "pricePaid"
      FROM customer_memberships
      WHERE "tenantId" = $1 AND "sharedRunId" = $2
      ORDER BY "createdAt"
    `,
    [tenantId, runId],
  );

  for (const m of memberRows) {
    members.push({
      customerId: m.customerId,
      amount: Math.max(0, Number(m.pricePaid || 0)),
      paymentType: "manual",
    });
  }

  if (!members.length) return { ok: false, error: "Shared membership run is empty" };

  return createSharedRun({
    tenantId,
    planId: run.planId,
    contributions: members,
    createdBy,
    groupId: run.groupId || null,
  });
}

/**
 * Top up one member's share of a shared run (extends their remaining
 * balance). paymentType: 'wallet' (debits that customer's wallet) or
 * 'manual'. All-or-nothing with the wallet debit.
 */
export async function topUpShare({
  tenantId,
  membershipId,
  amount,
  paymentType = "manual",
  createdBy = null,
}) {
  const value = Math.max(0, Number(amount || 0));

  if (!tenantId || !membershipId || value <= 0) {
    return { ok: false, error: "Invalid top-up details" };
  }

  await ensureSchema();

  const db = getDb();

  const { rows: membershipRows } = await db.query(
    `
      SELECT
        m.id,
        m."customerId",
        m."sharedRunId",
        p.price AS "planPrice",
        (
          SELECT COALESCE(SUM(m2."pricePaid"), 0)
          FROM customer_memberships m2
          WHERE m2."tenantId" = m."tenantId"
            AND m2."sharedRunId" = m."sharedRunId"
        ) AS "cohortFunded"
      FROM customer_memberships m
      JOIN membership_plans p ON p.id = m."planId"
      WHERE m.id = $1 AND m."tenantId" = $2 AND m.status = 'active'
      LIMIT 1
    `,
    [membershipId, tenantId],
  );

  const membership = membershipRows[0];

  if (!membership) {
    return { ok: false, error: "Active membership not found" };
  }

  if (!membership.sharedRunId) {
    return { ok: false, error: "Only shared membership shares can be topped up" };
  }

  /* Keep the pot ≤ plan price so renewals stay well-defined. */
  const planPrice = Math.max(0, Number(membership.planPrice || 0));

  const cohortFunded = Math.max(0, Number(membership.cohortFunded || 0));

  if (planPrice > 0 && cohortFunded + value > planPrice) {
    return {
      ok: false,
      error: `Contributions would exceed the plan price - only ${Math.max(
        0,
        planPrice - cohortFunded,
      )} more is allowed`,
    };
  }

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    if (paymentType === "wallet") {
      const result = await applyWalletTransaction({
        tenantId,
        customerId: membership.customerId,
        type: "debit",
        amount: value,
        reason: `Membership top-up`,
        createdBy,
        db: client,
      });

      if (!result.ok) {
        await client.query("ROLLBACK");
        return { ok: false, error: result.error || "Wallet payment failed" };
      }
    }

    const { rows } = await client.query(
      `
        UPDATE customer_memberships
        SET "pricePaid" = "pricePaid" + $1, "amountPaid" = "amountPaid" + $1
        WHERE id = $2 AND "tenantId" = $3
        RETURNING "pricePaid"
      `,
      [value, membershipId, tenantId],
    );

    await client.query("COMMIT");

    return { ok: true, pricePaid: Number(rows[0]?.pricePaid || 0) };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/**
 * Cancel a membership (owner action). Wallet payments are NOT refunded
 * automatically - the owner can credit the wallet separately.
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

export async function deleteMembership(tenantId, membershipId) {
  if (!tenantId || !membershipId) {
    return { ok: false, error: "Membership details are missing" };
  }

  await ensureSchema();

  const client = await getDb().connect();

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `
        SELECT m.id, m."customerId", m."pricePaid", m."paymentType",
               p.name AS "planName", p."walletCredit"
        FROM customer_memberships m
        JOIN membership_plans p ON p.id = m."planId"
        WHERE m.id = $1 AND m."tenantId" = $2
        LIMIT 1
      `,
      [membershipId, tenantId],
    );

    const membership = rows[0];

    if (!membership) {
      await client.query("ROLLBACK");
      return { ok: false, error: "Membership not found" };
    }

    const { rows: safetyRows } = await client.query(
      `
        SELECT
          EXISTS (
            SELECT 1 FROM membership_usages WHERE "membershipId" = $1
          ) AS "hasUsage",
          EXISTS (
            SELECT 1 FROM orders WHERE "membershipId" = $1
          ) AS "hasOrder"
      `,
      [membershipId],
    );

    if (safetyRows[0]?.hasUsage || safetyRows[0]?.hasOrder) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        error:
          "This membership is linked to an order. Cancel it instead of deleting it.",
      };
    }

    const price = Number(membership.pricePaid || 0);
    const walletCredit = Number(membership.walletCredit || 0);

    if (membership.paymentType === "wallet" && price > 0) {
      await applyWalletTransaction({
        tenantId,
        customerId: membership.customerId,
        type: "credit",
        amount: price,
        reason: `Duplicate enrollment refund - ${membership.planName}`,
        db: client,
      });
    }

    if (walletCredit > 0) {
      await applyWalletTransaction({
        tenantId,
        customerId: membership.customerId,
        type: "debit",
        amount: walletCredit,
        reason: `Duplicate membership benefit reversed - ${membership.planName}`,
        allowNegative: true,
        db: client,
      });
    }

    await client.query(
      `DELETE FROM customer_memberships WHERE id = $1 AND "tenantId" = $2`,
      [membershipId, tenantId],
    );

    await client.query("COMMIT");

    return { ok: true };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return {
      ok: false,
      error: error?.message || "Unable to delete membership",
    };
  } finally {
    client.release();
  }
}

/**
 * The customer-facing view of a shared membership run: who is in it,
 * what each contributed, and what everyone has redeemed.
 *
 * This is the storefront twin of `getMembershipUsageDetail` (which is the
 * business view) and is deliberately narrower:
 *
 *   - A cohort member's phone is another customer's contact detail, and
 *     this is served from a public storefront route, so it is returned
 *     ONLY as a display fallback for a member with no name on file -
 *     the counter has to have enrolled them somehow, and a bare
 *     "Member" row is useless to the rest of the group trying to work
 *     out who is who. A named member's `phone` is stripped to null
 *     before the row leaves this function, so their number never enters
 *     the payload at all and there is no second path that could widen
 *     it later. The UI renders the name when there is one.
 *   - `payments` is omitted entirely: wallet transaction history across
 *     other customers is nobody's business but theirs.
 *
 * `viewerCustomerId` only tags the caller's own row (`isSelf`) so the UI
 * can mark it without matching on names, which may be absent or shared.
 *
 * The pool totals are summed from the cohort, NOT taken from the viewer's
 * own membership - a member's `pricePaid` is their slice of the run, so
 * showing it beside a shared balance would read as the whole pot.
 */
export async function getSharedRunView({
  tenantId,
  sharedRunId,
  viewerCustomerId = null,
}) {
  if (!tenantId || !sharedRunId) return null;

  await ensureSchema();

  const db = getDb();

  const [{ rows: cohort }, { rows: groupRows }] = await Promise.all([
    db.query(
      `
        SELECT
          m."customerId",
          m.status,
          m."pricePaid",
          m."discountReceived",
          m."discountSaved",
          c.name,
          c.phone
        FROM customer_memberships m
        JOIN customers c ON c.id = m."customerId"
        WHERE m."tenantId" = $1 AND m."sharedRunId" = $2
        ORDER BY m."createdAt"
      `,
      [tenantId, sharedRunId],
    ),
    db.query(
      `
        SELECT g.name
        FROM customer_memberships m
        JOIN membership_groups g ON g.id = m."groupId"
        WHERE m."tenantId" = $1 AND m."sharedRunId" = $2
        LIMIT 1
      `,
      [tenantId, sharedRunId],
    ),
  ]);

  if (!cohort.length) return null;

  const members = cohort.map((row) => ({
    customerId: row.customerId,
    /*
     * Name when the counter captured one; the number only as a
     * fallback so an unnamed member is still identifiable to the rest
     * of the group. A named member's phone is dropped here.
     */
    name: row.name || null,
    phone: row.name ? null : row.phone || null,
    status: row.status,
    contributed: Math.max(0, Number(row.pricePaid || 0)),
    /*
     * `used` is the credit actually deducted from the member's prepaid
     * allowance (pricePaid − discountReceived elsewhere); `saved` is the
     * discount benefit granted on their bills. The two diverge when the
     * allowance runs short and the draw is clamped, so they are carried
     * separately rather than collapsed into one "spent" figure.
     */
    used: Math.max(0, Number(row.discountReceived || 0)),
    saved: Math.max(0, Number(row.discountSaved || 0)),
    remaining: Math.max(
      0,
      Number(row.pricePaid || 0) - Number(row.discountReceived || 0),
    ),
    isSelf: row.customerId === viewerCustomerId,
  }));

  /*
   * The viewer's own row goes first so the account screen can lead with
   * "You" instead of burying it between the other members. The stable
   * sort keeps the original createdAt order for everyone else.
   */
  members.sort((a, b) => {
    if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
    return 0;
  });

  const pool = members.reduce(
    (acc, member) => ({
      contributed: acc.contributed + member.contributed,
      used: acc.used + member.used,
      saved: acc.saved + member.saved,
      remaining: acc.remaining + member.remaining,
    }),
    { contributed: 0, used: 0, saved: 0, remaining: 0 },
  );

  /*
   * Every member's redemptions in one feed - the point of the view. A
   * member looking at the pool wants to know it is draining and who is
   * draining it, which the per-member split alone does not show.
   */
  const { rows: usageRows } = await db.query(
    `
      SELECT
        u.id,
        u."customerId",
        u.type,
        u."itemsUsed",
        u."discountAmount",
        u."balanceDraw",
        u."totalAmount",
        u."createdAt",
        c.name,
        c.phone
      FROM membership_usages u
      JOIN customer_memberships m ON m.id = u."membershipId"
      LEFT JOIN customers c ON c.id = u."customerId"
      WHERE u."tenantId" = $1 AND m."sharedRunId" = $2
      ORDER BY u."createdAt" DESC
      LIMIT 20
    `,
    [tenantId, sharedRunId],
  );

  const activity = usageRows.map((row) => ({
    id: row.id,
    customerId: row.customerId,
    // Same name-else-number rule as the member rows above.
    customerName: row.name || null,
    customerPhone: row.name ? null : row.phone || null,
    isSelf: row.customerId === viewerCustomerId,
    type: row.type,
    /*
     * The figure that actually left the shared pool is balanceDraw; the
     * discount granted on the bill is discountAmount. They differ when a
     * short allowance clamps the draw, so the feed carries both and the
     * UI never labels the discount as a pool deduction.
     */
    deducted: Number(row.balanceDraw || 0),
    discountAmount: Number(row.discountAmount || 0),
    totalAmount: Number(row.totalAmount || 0),
    createdAt: row.createdAt,
    items: (Array.isArray(row.itemsUsed) ? row.itemsUsed : []).map((item) => ({
      name: item.name || "Item",
      qty: Math.max(1, Number(item.qty || 1)),
      amount: Number(item.amount || 0),
    })),
  }));

  return {
    groupName: groupRows[0]?.name || null,
    memberCount: members.length,
    pool,
    members,
    activity,
  };
}

/**
 * History of one membership run: every purchase/renewal payment and
 * every redeemed benefit, newest first. For a shared run, also returns
 * the per-customer shares (contributed / used / remaining).
 */
export async function getMembershipUsageDetail(tenantId, membershipId) {
  await ensureSchema();

  const db = getDb();

  const { rows: membershipRows } = await db.query(
    `
      SELECT
        m.id,
        m."customerId",
        m."planId",
        m."groupId",
        m."sharedRunId",
        m.status,
        m."pricePaid",
        m."amountPaid",
        m."paymentType",
        m."startedAt",
        m."expiresAt",
        m."usesCount",
        m."discountReceived",
        m."discountSaved",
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

  const cohort = membership.sharedRunId
    ? (
        await db.query(
          `
            SELECT
              m.id,
              m."customerId",
              m.status,
              m."pricePaid",
              m."discountReceived",
              m."discountSaved",
              c.name,
              c.phone
            FROM customer_memberships m
            JOIN customers c ON c.id = m."customerId"
            WHERE m."tenantId" = $1 AND m."sharedRunId" = $2
            ORDER BY m."createdAt"
          `,
          [tenantId, membership.sharedRunId],
        )
      ).rows
    : null;

  const membershipIds = cohort ? cohort.map((s) => s.id) : [membershipId];

  const customerIds = cohort ? cohort.map((s) => s.customerId) : [membership.customerId];

  const [usages, payments] = await Promise.all([
    db.query(
      `
        SELECT
          u.id,
          u."membershipId",
          u."customerId",
          u."orderId",
          u.type,
          u."itemsUsed",
          u."discountAmount",
          u."balanceDraw",
          u."walletUsed",
          u."totalAmount",
          u."createdAt",
          c.name AS "customerName"
        FROM membership_usages u
        LEFT JOIN customers c ON c.id = u."customerId"
        WHERE u."membershipId" = ANY($1::text[])
        ORDER BY u."createdAt" DESC
        LIMIT 200
      `,
      [membershipIds],
    ),
    db.query(
      `
        SELECT "customerId", type, amount, reason, "createdAt"
        FROM wallet_transactions
        WHERE "customerId" = ANY($1::text[])
          AND (reason ILIKE 'Membership%' OR reason ILIKE 'Refund - order cancelled')
        ORDER BY "createdAt" DESC
        LIMIT 100
      `,
      [customerIds],
    ),
  ]);

  const shares = cohort
    ? cohort.map((row) => ({
        membershipId: row.id,
        customerId: row.customerId,
        customerName: row.name,
        customerPhone: row.phone,
        status: row.status,
        contributed: Number(row.pricePaid || 0),
        used: Number(row.discountReceived || 0),
        saved: Number(row.discountSaved || 0),
        remaining: Math.max(
          0,
          Number(row.pricePaid || 0) - Number(row.discountReceived || 0),
        ),
      }))
    : null;

  return {
    membership: {
      ...membership,
      contributed: Number(membership.pricePaid || 0),
      used: Number(membership.discountReceived || 0),
      remaining: Math.max(
        0,
        Number(membership.pricePaid || 0) - Number(membership.discountReceived || 0),
      ),
    },
    isShared: Boolean(membership.sharedRunId),
    shares,
    usages: usages.rows,
    payments: payments.rows,
  };
}
