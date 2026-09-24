import crypto from "crypto";
import { getDb, ensureSchema } from "./mongodb";
import { syncTenantFeatureCache } from "./features";

/* =========================================================
   GET CURRENT TENANT SUBSCRIPTION
========================================================= */

export async function getTenantSubscription(tenantId) {
  if (!tenantId) {
    return null;
  }

  await ensureSchema();

  const db = getDb();

  const result = await db.query(
    `
      SELECT
        s.id,
        s."tenantId" AS "tenantId",
        s."planId" AS "planId",
        s.status,
        s.amount,
        s."startedAt" AS "startedAt",
        s."expiresAt" AS "expiresAt",
        s."autoRenew" AS "autoRenew",
        s."createdAt" AS "createdAt",

        p.name AS "planName",
        p.slug AS "planSlug",
        p.price AS "planPrice",
        p."durationDays" AS "durationDays",
        p.description AS "planDescription",
        p.features AS "planFeatures",
        p.active AS "planActive"

      FROM subscriptions s

      INNER JOIN subscription_plans p
        ON p.id = s."planId"

      WHERE s."tenantId" = $1

      ORDER BY s."createdAt" DESC

      LIMIT 1
    `,
    [tenantId],
  );

  return result.rows[0] || null;
}

/* =========================================================
   GET PLAN BY ID
========================================================= */

export async function getSubscriptionPlan(planId) {
  if (!planId) {
    return null;
  }

  await ensureSchema();

  const db = getDb();

  const result = await db.query(
    `
      SELECT
        id,
        name,
        slug,
        price,
        "durationDays" AS "durationDays",
        description,
        features,
        active,
        "createdAt" AS "createdAt"
      FROM subscription_plans
      WHERE id = $1
      LIMIT 1
    `,
    [planId],
  );

  return result.rows[0] || null;
}

/* =========================================================
   GET PLAN BY SLUG
========================================================= */

export async function getSubscriptionPlanBySlug(slug) {
  if (!slug) {
    return null;
  }

  await ensureSchema();

  const db = getDb();

  const normalizedSlug = String(slug).trim().toLowerCase();

  const result = await db.query(
    `
      SELECT
        id,
        name,
        slug,
        price,
        "durationDays" AS "durationDays",
        description,
        features,
        active,
        "createdAt" AS "createdAt"
      FROM subscription_plans
      WHERE slug = $1
      LIMIT 1
    `,
    [normalizedSlug],
  );

  return result.rows[0] || null;
}

/* =========================================================
   GET FREE PLAN
========================================================= */

export async function getFreeSubscriptionPlan() {
  return getSubscriptionPlanBySlug("free");
}

/* =========================================================
   GET BUSINESS PLAN
========================================================= */

export async function getBusinessSubscriptionPlan() {
  return getSubscriptionPlanBySlug("business");
}

/* =========================================================
   GET GROWTH PLAN
========================================================= */

export async function getGrowthSubscriptionPlan() {
  return getSubscriptionPlanBySlug("growth");
}

/* =========================================================
   CREATE FREE SUBSCRIPTION
========================================================= */

export async function createFreeSubscription(tenantId) {
  if (!tenantId) {
    throw new Error("Tenant ID is required.");
  }

  await ensureSchema();

  const db = getDb();

  /*
   * If tenant already has a subscription, do not create
   * another one.
   */
  const existing = await getTenantSubscription(tenantId);

  if (existing) {
    return existing;
  }

  /*
   * Find Free plan by slug.
   *
   * NEVER use a hardcoded ID.
   */
  const freePlan = await getFreeSubscriptionPlan();

  if (!freePlan) {
    throw new Error("Free subscription plan is missing.");
  }

  if (!freePlan.active) {
    throw new Error("Free subscription plan is inactive.");
  }

  if (Number(freePlan.price || 0) !== 0) {
    throw new Error("The Free plan must have a price of 0.");
  }

  const subscriptionId = crypto.randomUUID();

  const startedAt = new Date().toISOString();

  /*
   * Free = lifetime.
   *
   * expiresAt = NULL
   */
  await db.query(
    `
      INSERT INTO subscriptions (
        id,
        "tenantId",
        "planId",
        status,
        amount,
        "startedAt",
        "expiresAt",
        "autoRenew",
        "createdAt"
      )
      VALUES (
        $1,
        $2,
        $3,
        'active',
        0,
        $4,
        NULL,
        false,
        $4
      )
    `,
    [subscriptionId, tenantId, freePlan.id, startedAt],
  );

  /*
   * Keep tenant summary synchronized.
   */
  await syncTenantSubscription(tenantId, subscriptionId, freePlan, {
    status: "active",
    startedAt,
    expiresAt: null,
    autoRenew: false,
  });

  return getTenantSubscription(tenantId);
}

/* =========================================================
   CHANGE TENANT SUBSCRIPTION
========================================================= */

export async function changeTenantSubscription({ tenantId, planId, amount }) {
  if (!tenantId) {
    throw new Error("Tenant ID is required.");
  }

  if (!planId) {
    throw new Error("Subscription plan ID is required.");
  }

  await ensureSchema();

  const db = getDb();

  /*
   * Plan ID must be the actual UUID from the database.
   */
  const plan = await getSubscriptionPlan(planId);

  if (!plan) {
    throw new Error("Subscription plan not found.");
  }

  if (!plan.active) {
    throw new Error("Subscription plan is inactive.");
  }

  const planPrice = Number(plan.price || 0);

  if (!Number.isFinite(planPrice) || planPrice < 0) {
    throw new Error("Invalid subscription plan price.");
  }

  /*
   * Database price is authoritative.
   */
  let subscriptionAmount = planPrice;

  if (amount !== undefined && amount !== null) {
    subscriptionAmount = Number(amount);

    if (!Number.isFinite(subscriptionAmount)) {
      throw new Error("Invalid subscription amount.");
    }

    if (subscriptionAmount !== planPrice) {
      throw new Error("Subscription amount does not match the selected plan.");
    }
  }

  const subscriptionId = crypto.randomUUID();

  const startedAt = new Date();

  let expiresAt = null;

  /*
   * Free:
   * durationDays = NULL
   *
   * Paid:
   * durationDays = 365
   */
  const durationDays = Number(plan.durationDays || 0);

  if (durationDays > 0) {
    expiresAt = new Date(startedAt);

    expiresAt.setDate(expiresAt.getDate() + durationDays);
  }

  const startedAtText = startedAt.toISOString();

  const expiresAtText = expiresAt ? expiresAt.toISOString() : null;

  /*
   * Mark old active subscriptions as replaced.
   */
  await db.query(
    `
      UPDATE subscriptions
      SET status = 'replaced'
      WHERE "tenantId" = $1
        AND status = 'active'
    `,
    [tenantId],
  );

  /*
   * Create new subscription.
   */
  await db.query(
    `
      INSERT INTO subscriptions (
        id,
        "tenantId",
        "planId",
        status,
        amount,
        "startedAt",
        "expiresAt",
        "autoRenew",
        "createdAt"
      )
      VALUES (
        $1,
        $2,
        $3,
        'active',
        $4,
        $5,
        $6,
        false,
        $5
      )
    `,
    [
      subscriptionId,
      tenantId,
      plan.id,
      subscriptionAmount,
      startedAtText,
      expiresAtText,
    ],
  );

  /*
   * Update tenant's current subscription.
   */
  await syncTenantSubscription(tenantId, subscriptionId, plan, {
    status: "active",
    startedAt: startedAtText,
    expiresAt: expiresAtText,
    autoRenew: false,
  });

  /*
   * Re-resolve the module set for the new plan (customers see their
   * unlocked modules; nav + APIs gate off these keys).
   */
  await syncTenantModules(tenantId);

  return getTenantSubscription(tenantId);
}

/* =========================================================
   SYNC TENANT MODULES
========================================================= */

/**
 * Plans no longer decide features — the Features marketplace does.
 * This now just mirrors the tenant's active feature activations onto
 * tenants.enabledModules (called on subscription changes to keep the
 * summary fresh).
 */
export async function syncTenantModules(tenantId) {
  if (!tenantId) {
    throw new Error("Tenant ID is required.");
  }

  return syncTenantFeatureCache(tenantId);
}

/* =========================================================
   SYNC TENANT SUBSCRIPTION
========================================================= */

async function syncTenantSubscription(
  tenantId,
  subscriptionId,
  plan,
  { status, startedAt, expiresAt, autoRenew },
) {
  const db = getDb();

  await db.query(
    `
      UPDATE tenants
      SET
        "subscriptionId" = $1,
        "subscriptionPlan" = $2,
        "subscriptionStatus" = $3,
        "subscriptionStartedAt" = $4,
        "subscriptionExpiresAt" = $5,
        "subscriptionAutoRenew" = $6
      WHERE id = $7
    `,
    [
      subscriptionId,
      plan.id,
      status,
      startedAt ? new Date(startedAt) : null,
      expiresAt ? new Date(expiresAt) : null,
      Boolean(autoRenew),
      tenantId,
    ],
  );
}

/* =========================================================
   CHECK EXPIRY
========================================================= */

export function isSubscriptionExpired(subscription) {
  if (!subscription) {
    return true;
  }

  /*
   * No expiry = lifetime.
   */
  if (!subscription.expiresAt) {
    return false;
  }

  const expiryDate = new Date(subscription.expiresAt);

  /*
   * Invalid date = expired.
   */
  if (Number.isNaN(expiryDate.getTime())) {
    return true;
  }

  return expiryDate.getTime() < Date.now();
}

/* =========================================================
   GET EFFECTIVE SUBSCRIPTION
========================================================= */

export async function getEffectiveTenantSubscription(tenantId) {
  if (!tenantId) {
    throw new Error("Tenant ID is required.");
  }

  /*
   * Get current subscription.
   */
  const subscription = await getTenantSubscription(tenantId);

  /*
   * No subscription:
   *
   * Automatically create Free.
   */
  if (!subscription) {
    return createFreeSubscription(tenantId);
  }

  /*
   * Free plan is lifetime.
   */
  if (subscription.planSlug === "free") {
    return subscription;
  }

  /*
   * Paid plan expired.
   */
  if (isSubscriptionExpired(subscription)) {
    const freePlan = await getFreeSubscriptionPlan();

    if (!freePlan) {
      throw new Error(
        "Free subscription plan is missing. Cannot downgrade expired subscription.",
      );
    }

    if (!freePlan.active) {
      throw new Error(
        "Free subscription plan is inactive. Cannot downgrade expired subscription.",
      );
    }

    return changeTenantSubscription({
      tenantId,
      planId: freePlan.id,
      amount: 0,
    });
  }

  return subscription;
}

/* =========================================================
   ACTIVATE FREE PLAN
========================================================= */

export async function activateFreePlan(tenantId) {
  if (!tenantId) {
    throw new Error("Tenant ID is required.");
  }

  const freePlan = await getFreeSubscriptionPlan();

  if (!freePlan) {
    throw new Error("Free subscription plan not found.");
  }

  if (!freePlan.active) {
    throw new Error("Free subscription plan is inactive.");
  }

  if (Number(freePlan.price || 0) !== 0) {
    throw new Error("The Free plan must have a price of 0.");
  }

  return changeTenantSubscription({
    tenantId,
    planId: freePlan.id,
    amount: 0,
  });
}

/* =========================================================
   ACTIVATE BUSINESS PLAN
========================================================= */

export async function activateBusinessPlan(tenantId) {
  const plan = await getBusinessSubscriptionPlan();

  if (!plan) {
    throw new Error("Business subscription plan not found.");
  }

  return changeTenantSubscription({
    tenantId,
    planId: plan.id,
    amount: Number(plan.price),
  });
}

/* =========================================================
   ACTIVATE GROWTH PLAN
========================================================= */

export async function activateGrowthPlan(tenantId) {
  const plan = await getGrowthSubscriptionPlan();

  if (!plan) {
    throw new Error("Growth subscription plan not found.");
  }

  return changeTenantSubscription({
    tenantId,
    planId: plan.id,
    amount: Number(plan.price),
  });
}
