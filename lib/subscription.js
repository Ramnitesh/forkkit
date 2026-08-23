import crypto from "crypto";
import { getDb, ensureSchema } from "./db";

/* =========================================================
   GET CURRENT TENANT SUBSCRIPTION
========================================================= */

export async function getTenantSubscription(tenantId) {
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

        p.name AS planName,
        p.slug AS planSlug,
        p.price AS planPrice,
        p.durationDays,
        p.description AS planDescription,
        p.features AS planFeatures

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
   GET PLAN
========================================================= */

export async function getSubscriptionPlan(planId) {
  await ensureSchema();

  const db = getDb();

  const result = await db.query(
    `
      SELECT *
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
  await ensureSchema();

  const db = getDb();

  const result = await db.query(
    `
      SELECT *
      FROM subscription_plans
      WHERE slug = $1
      LIMIT 1
    `,
    [slug],
  );

  return result.rows[0] || null;
}

/* =========================================================
   CREATE FREE SUBSCRIPTION
========================================================= */

export async function createFreeSubscription(tenantId) {
  await ensureSchema();

  const db = getDb();

  const existing = await getTenantSubscription(tenantId);

  if (existing) {
    return existing;
  }

  const subscriptionId = crypto.randomUUID();

  const now = new Date().toISOString();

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
        'plan_free',
        'active',
        0,
        $3,
        NULL,
        false,
        $3
      )
    `,
    [subscriptionId, tenantId, now],
  );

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
  await ensureSchema();

  const db = getDb();

  const plan = await getSubscriptionPlan(planId);

  if (!plan) {
    throw new Error("Subscription plan not found.");
  }

  if (!plan.active) {
    throw new Error("Subscription plan is inactive.");
  }

  const subscriptionId = crypto.randomUUID();

  const startedAt = new Date();

  let expiresAt = null;

  if (plan.durationDays) {
    expiresAt = new Date(startedAt);

    expiresAt.setDate(expiresAt.getDate() + Number(plan.durationDays));
  }

  const startedAtText = startedAt.toISOString();
  const expiresAtText = expiresAt ? expiresAt.toISOString() : null;

  /*
   * Mark previous subscription as replaced.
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
   * Create new subscription.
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
      planId,
      amount !== undefined ? Number(amount) : Number(plan.price),
      startedAtText,
      expiresAtText,
    ],
  );

  /*
   * Update tenant current subscription.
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

  if (!subscription.expiresAt) {
    return false;
  }

  return new Date(subscription.expiresAt) < new Date();
}

/* =========================================================
   GET EFFECTIVE SUBSCRIPTION
========================================================= */

export async function getEffectiveTenantSubscription(tenantId) {
  const subscription = await getTenantSubscription(tenantId);

  if (!subscription) {
    await createFreeSubscription(tenantId);

    return getTenantSubscription(tenantId);
  }

  /*
   * Free plan never expires.
   */
  if (subscription.planSlug === "free") {
    return subscription;
  }

  /*
   * Paid plan expired.
   */
  if (isSubscriptionExpired(subscription)) {
    await changeTenantSubscription({
      tenantId,
      planId: "plan_free",
      amount: 0,
    });

    return getTenantSubscription(tenantId);
  }

  return subscription;
}
