/**
 * verify-entitlements-migration.mjs
 *
 * Verifies the Plans/Subscriptions -> Feature Entitlements migration.
 *
 * Before the destructive cleanup:
 *   node scripts/verify/verify-entitlements-migration.mjs --before-drop
 *
 * After the destructive cleanup:
 *   node scripts/verify/verify-entitlements-migration.mjs --after-drop
 *
 * Exits non-zero on the first failed assertion so it can gate a deploy.
 */

import "dotenv/config";
import { Client } from "pg";

import {
  PREMIUM_STOREFRONT_KEY,
  CATALOG_250_KEY,
  UNLIMITED_CATALOG_KEY,
  BOOKINGS_KEY,
  BASE_FEATURE_KEY,
} from "../../lib/business/modules.js";

const DATABASE_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL;

if (!DATABASE_URL) {
  console.error("Missing DATABASE_URL / POSTGRES_URL.");
  process.exit(1);
}

const mode = process.argv.includes("--after-drop") ? "after-drop" : "before-drop";
const client = new Client({ connectionString: DATABASE_URL });

const failures = [];

function assert(condition, message) {
  if (condition) {
    console.log(`  OK   ${message}`);
    return;
  }
  console.error(`  FAIL ${message}`);
  failures.push(message);
}

async function tableExists(table) {
  const { rows } = await client.query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = $1`,
    [table],
  );
  return rows.length > 0;
}

async function columnExists(table, column) {
  const { rows } = await client.query(
    `SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
    [table, column],
  );
  return rows.length > 0;
}

async function activeKeys(tenantId) {
  const { rows } = await client.query(
    `
      SELECT DISTINCT fa."featureKey" AS key
      FROM feature_activations fa
      WHERE fa."tenantId" = $1
        AND fa.status = 'active'
        AND (
          fa."expiresAt" IS NULL
          OR fa."expiresAt"::timestamptz > NOW()
        )
        AND NOT EXISTS (
          SELECT 1 FROM features f
          WHERE f.key = fa."featureKey" AND f.status = 'disabled'
        )
      ORDER BY key
    `,
    [tenantId],
  );
  return rows.map((row) => row.key);
}

async function main() {
  await client.connect();

  console.log(`Verification mode: ${mode}\n`);

  const hasPlans = await tableExists("subscription_plans");
  const hasSubscriptions = await tableExists("subscriptions");
  const hasPaymentRequests = await tableExists("subscription_payment_requests");

  if (mode === "before-drop") {
    console.log("Legacy tables (expected before drop)");
    assert(hasPlans, "subscription_plans exists");
    assert(hasSubscriptions, "subscriptions exists");
    assert(hasPaymentRequests, "subscription_payment_requests exists");
  } else {
    console.log("Legacy tables (expected gone after drop)");
    assert(!hasPlans, "subscription_plans is gone");
    assert(!hasSubscriptions, "subscriptions is gone");
    assert(!hasPaymentRequests, "subscription_payment_requests is gone");

    console.log("\nLegacy tenant columns (expected gone after drop)");
    for (const column of [
      "subscriptionId",
      "subscriptionPlan",
      "subscriptionStatus",
      "subscriptionStartedAt",
      "subscriptionExpiresAt",
      "subscriptionAutoRenew",
      "activePlan",
    ]) {
      assert(!(await columnExists("tenants", column)), `tenants.${column} is gone`);
    }

    console.log("\nLegacy feature rows (expected gone after drop)");
    const { rows: legacyFeatures } = await client.query(
      `SELECT key FROM features WHERE key = 'storefrontPro'`,
    );
    assert(legacyFeatures.length === 0, "features.storefrontPro is gone");

    const { rows: legacyActivations } = await client.query(
      `SELECT 1 FROM feature_activations WHERE "featureKey" = 'storefrontPro'`,
    );
    assert(legacyActivations.length === 0, "feature_activations.storefrontPro is gone");
  }

  /*
   * Per-tenant entitlement assertions. The legacy subscription rows are the
   * source of truth for what each tenant is owed before the drop, so this
   * block only runs in before-drop mode.
   */
  if (mode === "before-drop") {
    const { rows: paidTenants } = await client.query(`
      SELECT
        t.id AS "tenantId",
        t.slug,
        p.slug AS "planSlug",
        (
          SELECT COUNT(*)::int FROM products pr WHERE pr."tenantId" = t.id
        ) AS "productCount"
      FROM tenants t
      INNER JOIN LATERAL (
        SELECT s.*
        FROM subscriptions s
        WHERE s."tenantId" = t.id
          AND s.status = 'active'
        ORDER BY s."createdAt" DESC NULLS LAST
        LIMIT 1
      ) s ON TRUE
      INNER JOIN subscription_plans p ON p.id = s."planId"
      WHERE p.active = TRUE
        AND COALESCE(p.price, 0) > 0
        AND (
          s."expiresAt" IS NULL
          OR s."expiresAt"::timestamptz > NOW()
        )
      ORDER BY t.slug
    `);

    console.log(`\nPaid tenants (${paidTenants.length})`);

    for (const tenant of paidTenants) {
      const keys = await activeKeys(tenant.tenantId);
      const planSlug = String(tenant.planSlug || "").toLowerCase();
      const expected = [PREMIUM_STOREFRONT_KEY];

      if (planSlug === "growth") {
        expected.push(UNLIMITED_CATALOG_KEY, BOOKINGS_KEY);
      } else {
        expected.push(CATALOG_250_KEY);
      }

      for (const key of expected) {
        assert(
          keys.includes(key),
          `${tenant.slug} (${planSlug}) has ${key} active`,
        );
      }

      if (planSlug !== "growth" && Number(tenant.productCount || 0) <= 250) {
        assert(
          !keys.includes(UNLIMITED_CATALOG_KEY),
          `${tenant.slug} (${planSlug}) no longer has unlimitedCatalog active`,
        );
      }

      if (planSlug === "growth") {
        assert(
          !keys.includes(CATALOG_250_KEY),
          `${tenant.slug} (growth) does not have catalog250 active`,
        );
      }
    }
  }

  console.log("\nGlobal entitlement invariants");

  const { rows: activeLegacy } = await client.query(`
    SELECT COUNT(*)::int AS count
    FROM feature_activations
    WHERE "featureKey" = 'storefrontPro'
      AND status = 'active'
      AND "source" IN ('plan', 'plan-migration')
  `);
  assert(activeLegacy[0].count === 0, "no active plan-derived storefrontPro activations");

  const { rows: bothTiers } = await client.query(`
    SELECT fa."tenantId", t.slug
    FROM feature_activations fa
    INNER JOIN tenants t ON t.id = fa."tenantId"
    WHERE fa."featureKey" IN ('catalog250', 'unlimitedCatalog')
      AND fa.status = 'active'
    GROUP BY fa."tenantId", t.slug
    HAVING COUNT(DISTINCT fa."featureKey") > 1
  `);
  assert(
    bothTiers.length === 0,
    "no tenant has both catalog250 and unlimitedCatalog active",
  );

  const { rows: counts } = await client.query(`
    SELECT
      (SELECT COUNT(*)::int FROM tenants) AS tenants,
      (SELECT COUNT(*)::int FROM products) AS products,
      (SELECT COUNT(*)::int FROM categories) AS categories,
      (SELECT COUNT(*)::int FROM feature_activations) AS activations
  `);
  console.log(
    `\nCounts: tenants=${counts[0].tenants} products=${counts[0].products} categories=${counts[0].categories} activations=${counts[0].activations}`,
  );
  assert(counts[0].tenants > 0, "tenants were preserved");
  assert(counts[0].products > 0, "products were preserved");
  assert(counts[0].categories > 0, "categories were preserved");

  /*
   * enabledModules must mirror getActiveFeatures(): base features plus
   * active, non-expired, non-disabled activations.
   */
  const { rows: tenants } = await client.query(
    `SELECT id, slug, "enabledModules" FROM tenants ORDER BY slug`,
  );

  let mirrorMismatches = 0;

  for (const tenant of tenants) {
    const { rows: expectedRows } = await client.query(
      `
        SELECT key
        FROM (
          SELECT f.key
          FROM features f
          WHERE f."isBase" = true AND f.status <> 'disabled'

          UNION

          SELECT fa."featureKey" AS key
          FROM feature_activations fa
          WHERE fa."tenantId" = $1
            AND fa.status = 'active'
            AND (
              fa."expiresAt" IS NULL
              OR fa."expiresAt"::timestamptz > NOW()
            )
            AND NOT EXISTS (
              SELECT 1 FROM features f
              WHERE f.key = fa."featureKey" AND f.status = 'disabled'
            )
        ) active
        ORDER BY key
      `,
      [tenant.id],
    );

    const expected = expectedRows.map((row) => row.key);
    const actual = Array.isArray(tenant.enabledModules)
      ? [...tenant.enabledModules].sort()
      : [];

    if (JSON.stringify(expected) !== JSON.stringify(actual)) {
      mirrorMismatches += 1;
      console.error(
        `  FAIL ${tenant.slug} enabledModules mismatch: expected ${JSON.stringify(expected)} got ${JSON.stringify(actual)}`,
      );
      failures.push(`${tenant.slug} enabledModules mismatch`);
    }
  }

  assert(
    mirrorMismatches === 0,
    "tenants.enabledModules matches active features for every tenant",
  );

  console.log("\nResult");
  if (failures.length) {
    console.error(`${failures.length} assertion(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log("All assertions passed.");
  }
}

main()
  .catch((error) => {
    console.error("Verification failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end();
  });
