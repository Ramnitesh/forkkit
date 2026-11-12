import crypto from "crypto";
import { getDb, ensureSchema } from "./mongodb";
import { syncTenantFeatureCache, deactivateFeature } from "./features";
import { PAID_PLAN_FEATURE_KEYS, PREMIUM_STOREFRONT_KEY, UNLIMITED_CATALOG_KEY, STOREFRONT_PRO_KEY } from "./modules";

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

  /*
   * Keep the Storefront Pro feature row in step with the base plan: a
   * paid plan activates it (the tenant can then turn it off any time),
   * a free plan / downgrade deactivates it when a row already exists.
   * This is what makes the plan and the feature-card lifecycle agree.
   */
  if (planPrice > 0) {
    await setStorefrontProActivation(tenantId, {
      status: "active",
      amount: subscriptionAmount,
    });
  } else if (await hasStorefrontProActivation(tenantId)) {
    await setStorefrontProActivation(tenantId, { status: "deactivated" });
  }

  return getTenantSubscription(tenantId);
}

/* =========================================================
   SYNC TENANT MODULES
========================================================= */

/**
 * Plans no longer decide features - the Features marketplace does.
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
   STOREFRONT PRO - THE PAID BASE PLAN AS A DERIVED ENTITLEMENT
========================================================= */

/**
 * True when a subscription row represents the paid base plan
 * (Business, Growth - or any future priced tier).
 *
 * This is the canonical "paid vs free" test for the base plan. The
 * marketing name on the Features page is "Storefront Pro": every
 * paid-vs-free gate in the product routes through this one predicate
 * instead of re-deriving paid-ness from plan slugs or prices in a
 * dozen places.
 *
 * Free plan (slug "free", price 0) is never Pro. A plan row that a
 * platform admin has taken offline (active = false) is not Pro either -
 * existing tenants keep their data but must not keep buying new rights.
 */
export function subscriptionHasStorefrontPro(subscription) {
  if (!subscription) return false;

  if (String(subscription.planSlug || "").toLowerCase() === "free") {
    return false;
  }

  if (subscription.planActive === false) {
    return false;
  }

  return Number(subscription.planPrice || 0) > 0;
}

/**
 * Whether the tenant's Storefront Pro entitlement is live.
 *
 * The entitlement is a real feature row once one exists (created by the
 * plan payment approvals / admin grant / tenant deactivation paths below),
 * so it behaves exactly like the add-on features: a tenant can turn it
 * off (keeping the paid subscription on record) and reactivate by paying
 * again, and an admin can grant / revoke it.
 *
 * Tenants who paid before this feature existed have no row yet - fall
 * back to the effective subscription so nothing flips off mid-migration.
 * Once any sync path materializes a row, the row is authoritative.
 */
export async function tenantHasStorefrontPro(tenantId) {
  if (!tenantId) return false;

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT status, "expiresAt"
      FROM feature_activations
      WHERE "tenantId" = $1
        AND "featureKey" = $2
      LIMIT 1
    `,
    [tenantId, PREMIUM_STOREFRONT_KEY],
  );

  const row = rows[0] || null;

  if (row) {
    if (row.status !== "active") return false;

    if (row.expiresAt && new Date(row.expiresAt).getTime() <= Date.now()) {
      return false;
    }

    return true;
  }

  /* Legacy fallback: no row yet - the effective subscription decides. */
  const subscription = await getEffectiveTenantSubscription(tenantId);

  return subscriptionHasStorefrontPro(subscription);
}

/**
 * Whether a Storefront Pro feature row already exists for the tenant
 * (regardless of state) - lets free-plan paths avoid materializing
 * spurious "deactivated" rows for tenants that were never paid.
 */
export async function hasStorefrontProActivation(tenantId) {
  if (!tenantId) return false;

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT 1
      FROM feature_activations
      WHERE "tenantId" = $1
        AND "featureKey" = $2
      LIMIT 1
    `,
    [tenantId, PREMIUM_STOREFRONT_KEY],
  );

  return rows.length > 0;
}

/**
 * Upsert the Storefront Pro feature activation row - the materialized
 * mirror of the paid base plan.
 *
 * `status: "active"` gives the tenant the paid-storefront entitlement
 * with a one-year window from now; `status: "deactivated"` turns it off
 * while keeping the row (and therefore the "pay to bring it back"
 * lifecycle) intact.
 *
 * This deliberately writes the row directly instead of going through
 * activateFeature(): Storefront Pro is billed by subscription payments,
 * not the feature cart, so its row must never be refused by the
 * catalog's availability flags. `client` runs the write inside a
 * caller's transaction (the platform payment-approval path), matching
 * activateFeature's all-or-nothing behaviour.
 */
export async function setStorefrontProActivation(
  tenantId,
  {
    status = "active",
    amount = 0,
    paymentRef = null,
    activatedBy = null,
    adminNote = null,
    client = null,
  } = {},
) {
  if (!tenantId) return null;

  await ensureSchema();

  const db = client || getDb();

  const now = new Date();

  const startedAt = now.toISOString();

  let expiresAt = null;

  if (status === "active") {
    const expiry = new Date(now);

    expiry.setDate(expiry.getDate() + 365);

    expiresAt = expiry.toISOString();
  }

  const { rows } = await db.query(
    `
      SELECT id
      FROM feature_activations
      WHERE "tenantId" = $1
        AND "featureKey" = $2
      LIMIT 1
    `,
    [tenantId, PREMIUM_STOREFRONT_KEY],
  );

  const chargeAmount = Number(amount || 0);

  const effectiveRef = paymentRef ? String(paymentRef).trim() : null;

  const effectiveNote = adminNote ? String(adminNote).trim() : null;

  if (rows[0]) {
    if (status === "active") {
      await db.query(
        `
          UPDATE feature_activations
          SET
            status = $3,
            "startedAt" = $4,
            "expiresAt" = $5,
            amount = $6,
            "paymentRef" = $7,
            "activatedBy" = $8,
            "adminNote" = $9,
            "updatedAt" = $10
          WHERE id = $1 AND "tenantId" = $2
        `,
        [
          rows[0].id,
          tenantId,
          status,
          startedAt,
          expiresAt,
          chargeAmount,
          effectiveRef,
          activatedBy,
          effectiveNote,
          now.toISOString(),
        ],
      );
    } else {
      /*
       * Turning off keeps the row's payment provenance intact (same as
       * deactivateFeature): the last payment record stays visible and
       * the tenant can pay to bring the plan back.
       */
      await db.query(
        `
          UPDATE feature_activations
          SET status = $3, "updatedAt" = $4
          WHERE id = $1 AND "tenantId" = $2
        `,
        [rows[0].id, tenantId, status, now.toISOString()],
      );
    }
  } else {
    const id = crypto.randomUUID();

    await db.query(
      `
        INSERT INTO feature_activations (
          id, "tenantId", "featureKey", status,
          "startedAt", "expiresAt", amount,
          "paymentType", "paymentRef", "activatedBy",
          source, "adminNote",
          "createdAt", "updatedAt"
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          'manual', $8, $9,
          'tenant', $10,
          $11, $11
        )
      `,
      [
        id,
        tenantId,
        PREMIUM_STOREFRONT_KEY,
        status,
        startedAt,
        expiresAt,
        chargeAmount,
        effectiveRef,
        activatedBy,
        effectiveNote,
        now.toISOString(),
      ],
    );
  }

  if (!client) await syncTenantFeatureCache(tenantId);

  return { ok: true, status };
}

/**
 * Tenant-facing "turn off" for Storefront Pro - same keep-your-data /
 * pay-to-come-back semantics as the add-on features.
 *
 * The row normally exists (created when the plan payment was approved),
 * so deactivateFeature flips it. A tenant who paid before the feature
 * existed has no row: materialize one as deactivated so the entitlement
 * genuinely reads as off, even though the paid subscription row stays
 * on record - their payment history is untouched and paying again
 * reactivates.
 */
export async function deactivateStorefrontPro(tenantId) {
  const result = await deactivateFeature(tenantId, PREMIUM_STOREFRONT_KEY);

  if (result.ok) return result;

  await setStorefrontProActivation(tenantId, {
    status: "deactivated",
    amount: 0,
  });

  return { ok: true };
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
