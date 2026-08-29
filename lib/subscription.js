import crypto from "crypto";
import { getDb, ensureSchema } from "./db";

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
        s.tenantId,
        s.planId,
        s.status,
        s.amount,
        s.startedAt,
        s.expiresAt,
        s.autoRenew,
        s.createdAt,

        p.name AS planName,
        p.slug AS planSlug,
        p.price AS planPrice,
        p.durationDays,
        p.description AS planDescription,
        p.features AS planFeatures,
        p.active AS planActive

      FROM subscriptions s

      INNER JOIN subscription_plans p
        ON p.id = s.planId

      WHERE s.tenantId = $1

      ORDER BY s.createdAt DESC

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
        durationDays,
        description,
        features,
        active,
        createdAt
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

  const result = await db.query(
    `
      SELECT
        id,
        name,
        slug,
        price,
        durationDays,
        description,
        features,
        active,
        createdAt
      FROM subscription_plans
      WHERE slug = $1
      LIMIT 1
    `,
    [String(slug).trim().toLowerCase()],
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
   CREATE FREE SUBSCRIPTION
========================================================= */

export async function createFreeSubscription(tenantId) {
  if (!tenantId) {
    throw new Error("Tenant ID is required.");
  }

  await ensureSchema();

  const db = getDb();

  /*
   * Check whether tenant already has a subscription.
   */
  const existingResult = await db.query(
    `
      SELECT
        id,
        tenantId,
        planId,
        status,
        amount,
        startedAt,
        expiresAt,
        autoRenew,
        createdAt
      FROM subscriptions
      WHERE tenantId = $1
      ORDER BY createdAt DESC
      LIMIT 1
    `,
    [tenantId],
  );

  if (existingResult.rows[0]) {
    return getTenantSubscription(tenantId);
  }

  /*
   * IMPORTANT:
   *
   * Do not use a hardcoded plan ID such as:
   *
   *     plan_free
   *
   * Plan IDs are UUIDs.
   *
   * Find the Free plan using its stable slug instead.
   */
  const freePlan = await getFreeSubscriptionPlan();

  if (!freePlan) {
    throw new Error(
      "Free subscription plan is missing. Please make sure the default Free plan is seeded correctly.",
    );
  }

  if (!freePlan.active) {
    throw new Error("Free subscription plan is inactive.");
  }

  if (Number(freePlan.price || 0) !== 0) {
    throw new Error("The Free plan must have a price of 0.");
  }

  const subscriptionId = crypto.randomUUID();

  const now = new Date();

  /*
   * Free plan is lifetime/no-expiry.
   */
  const startedAt = now.toISOString();

  await db.query(
    `
      INSERT INTO subscriptions (
        id,
        tenantId,
        planId,
        status,
        amount,
        startedAt,
        expiresAt,
        autoRenew,
        createdAt
      )
      VALUES (
        $1,
        $2,
        $3,
        'active',
        $4,
        $5,
        NULL,
        false,
        $5
      )
    `,
    [subscriptionId, tenantId, freePlan.id, 0, startedAt],
  );

  /*
   * Update tenant's current subscription.
   */
  await db.query(
    `
      UPDATE tenants
      SET subscriptionId = $1
      WHERE id = $2
    `,
    [subscriptionId, tenantId],
  );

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
   * Load the selected plan.
   *
   * planId should be the UUID from subscription_plans.id.
   */
  const plan = await getSubscriptionPlan(planId);

  if (!plan) {
    throw new Error("Subscription plan not found.");
  }

  if (!plan.active) {
    throw new Error("Subscription plan is inactive.");
  }

  /*
   * Database plan price is authoritative.
   */
  const planPrice = Number(plan.price || 0);

  if (!Number.isFinite(planPrice) || planPrice < 0) {
    throw new Error("Invalid subscription plan price.");
  }

  /*
   * Amount is optional.
   *
   * If supplied, it must match the database plan price.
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
   * durationDays:
   *
   * 0 / null = lifetime
   * > 0       = expires after specified number of days
   */
  const durationDays = Number(plan.durationDays || 0);

  if (durationDays > 0) {
    expiresAt = new Date(startedAt);

    expiresAt.setDate(expiresAt.getDate() + durationDays);
  }

  const startedAtText = startedAt.toISOString();

  const expiresAtText = expiresAt ? expiresAt.toISOString() : null;

  /*
   * Mark previous active subscriptions as replaced.
   */
  await db.query(
    `
      UPDATE subscriptions
      SET status = 'replaced'
      WHERE tenantId = $1
        AND status = 'active'
    `,
    [tenantId],
  );

  /*
   * Create the new subscription.
   */
  await db.query(
    `
      INSERT INTO subscriptions (
        id,
        tenantId,
        planId,
        status,
        amount,
        startedAt,
        expiresAt,
        autoRenew,
        createdAt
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
  await db.query(
    `
      UPDATE tenants
      SET subscriptionId = $1
      WHERE id = $2
    `,
    [subscriptionId, tenantId],
  );

  return getTenantSubscription(tenantId);
}

/* =========================================================
   CHECK EXPIRY
========================================================= */

export function isSubscriptionExpired(subscription) {
  if (!subscription) {
    return true;
  }

  /*
   * No expiry means lifetime subscription.
   */
  if (!subscription.expiresAt) {
    return false;
  }

  const expiryDate = new Date(subscription.expiresAt);

  /*
   * Invalid date should be considered expired.
   */
  if (Number.isNaN(expiryDate.getTime())) {
    return true;
  }

  return expiryDate < new Date();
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
   * Automatically create Free plan.
   */
  if (!subscription) {
    return createFreeSubscription(tenantId);
  }

  /*
   * Free plan:
   *
   * Free is lifetime/no-expiry.
   *
   * We identify it by slug, not hardcoded UUID.
   */
  if (subscription.planSlug === "free") {
    return subscription;
  }

  /*
   * Paid plan expired.
   */
  if (isSubscriptionExpired(subscription)) {
    /*
     * Find Free plan using slug.
     */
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

    /*
     * Downgrade to Free.
     *
     * Use the actual UUID from the database.
     */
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

  await ensureSchema();

  /*
   * Find Free plan by stable slug.
   *
   * NEVER use:
   *
   *     plan_free
   *
   * because the ID is UUID based.
   */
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
