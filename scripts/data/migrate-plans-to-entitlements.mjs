/**
 * migrate-plans-to-entitlements.mjs
 *
 * One-off, idempotent migration from the legacy Plans/Subscriptions model to
 * Feature Entitlements.
 *
 * Mapping (agreed with the product owner):
 *   - active Business subscription -> premiumStorefront + catalog250
 *   - active Growth subscription   -> premiumStorefront + unlimitedCatalog + bookings
 *   - active free / pay-as-you-go  -> no paid entitlements (purchased add-ons survive)
 *   - active legacy storefrontPro  -> premiumStorefront + catalog250
 *
 * Safety rules:
 *   - Never overwrites a tenant- or admin-owned activation.
 *   - Never deletes product / category / storefront data.
 *   - Keeps legacy rows for the destructive cleanup step.
 *   - Runs in a transaction; --apply commits, otherwise the transaction rolls back.
 *   - --apply requires --backup <file> so the operator has to point at the dump
 *     taken before the migration.
 *
 * Usage:
 *   node scripts/data/migrate-plans-to-entitlements.mjs
 *   node scripts/data/migrate-plans-to-entitlements.mjs --apply \
 *     --backup backups/forkkit-pre-entitlements-YYYYMMDD-HHMMSS.dump
 */

import "dotenv/config";
import fs from "node:fs";
import { Client } from "pg";

import {
  FEATURES,
  PREMIUM_STOREFRONT_KEY,
  CATALOG_250_KEY,
  UNLIMITED_CATALOG_KEY,
  BOOKINGS_KEY,
} from "../../lib/business/modules.js";

const DATABASE_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL;

if (!DATABASE_URL) {
  console.error("Missing DATABASE_URL / POSTGRES_URL.");
  process.exit(1);
}

const apply = process.argv.includes("--apply");
const backupFlag = process.argv.indexOf("--backup");
const backupPath = backupFlag !== -1 ? process.argv[backupFlag + 1] : null;

if (apply && (!backupPath || !fs.existsSync(backupPath))) {
  console.error(
    "Refusing to apply without a verified backup. Pass --backup <path-to-dump>.",
  );
  process.exit(1);
}

const BOOKINGS = FEATURES[BOOKINGS_KEY];

if (!BOOKINGS) {
  console.error(
    `Feature "${BOOKINGS_KEY}" is missing from lib/business/modules.js. Add it before migrating.`,
  );
  process.exit(1);
}

const now = new Date().toISOString();

function oneYearFromNow() {
  const date = new Date();
  date.setFullYear(date.getFullYear() + 1);
  return date.toISOString();
}

function expiryOrYear(expiresAt) {
  return expiresAt || oneYearFromNow();
}

const client = new Client({ connectionString: DATABASE_URL });

async function tableExists(table) {
  const { rows } = await client.query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = $1`,
    [table],
  );
  return rows.length > 0;
}

async function ensureBookingsFeature() {
  const seedLimit = (value) => {
    if (value === null || value === undefined || value === "") return null;
    const number = Number(value);
    return Number.isFinite(number) ? Math.trunc(number) : null;
  };

  await client.query(
    `
      INSERT INTO features (
        key, label, description, icon,
        "yearlyPrice", status, "isBase", "sortOrder",
        "productLimit", "categoryLimit", "imageLimit", "updatedAt"
      )
      VALUES ($1, $2, $3, $4, $5, 'available', false, $6, $7, $8, $9, NOW()::text)
      ON CONFLICT (key) DO NOTHING
    `,
    [
      BOOKINGS.key,
      BOOKINGS.label,
      BOOKINGS.description || null,
      BOOKINGS.icon || null,
      Number(BOOKINGS.yearlyPrice || 0),
      Object.keys(FEATURES).indexOf(BOOKINGS_KEY),
      seedLimit(BOOKINGS.productLimit),
      seedLimit(BOOKINGS.categoryLimit),
      seedLimit(BOOKINGS.imageLimit),
    ],
  );
}

async function upsertPlanActivation({
  tenantId,
  featureKey,
  expiresAt,
  note,
}) {
  await client.query(
    `
      INSERT INTO feature_activations (
        id, "tenantId", "featureKey", status, "startedAt", "expiresAt",
        amount, "paymentType", "paymentRef", "activatedBy", "createdAt",
        "updatedAt", source, "adminNote"
      )
      VALUES (
        gen_random_uuid()::text, $1, $2, 'active', $3, $4,
        0, 'plan-migration', NULL, 'system', $5, $5, 'plan-migration', $6
      )
      ON CONFLICT ("tenantId", "featureKey") DO UPDATE SET
        status = 'active',
        "startedAt" = EXCLUDED."startedAt",
        "expiresAt" = EXCLUDED."expiresAt",
        amount = 0,
        "paymentType" = 'plan-migration',
        "updatedAt" = EXCLUDED."updatedAt",
        source = 'plan-migration',
        "adminNote" = EXCLUDED."adminNote"
      WHERE feature_activations.source IN ('plan', 'plan-migration')
    `,
    [tenantId, featureKey, now, expiresAt, now, note],
  );
}

async function deactivatePlanActivation({ tenantId, featureKey, note }) {
  await client.query(
    `
      UPDATE feature_activations
      SET
        status = 'deactivated',
        "updatedAt" = $3,
        "adminNote" = $4
      WHERE "tenantId" = $1
        AND "featureKey" = $2
        AND status = 'active'
        AND source IN ('plan', 'plan-migration')
    `,
    [tenantId, featureKey, now, note],
  );
}

async function main() {
  await client.connect();

  console.log(apply ? "APPLY mode" : "DRY RUN (no changes will be committed)");

  const hasPlans = await tableExists("subscription_plans");
  const hasSubscriptions = await tableExists("subscriptions");

  if (!hasPlans || !hasSubscriptions) {
    console.log("Legacy plan tables are already gone - nothing to migrate.");
    return;
  }

  await client.query("BEGIN");

  await ensureBookingsFeature();

  const { rows: paidTenants } = await client.query(`
    SELECT
      t.id AS "tenantId",
      t.slug,
      p.slug AS "planSlug",
      p.price AS "planPrice",
      s."expiresAt" AS "subscriptionExpiresAt",
      (
        SELECT COUNT(*)::int
        FROM products pr
        WHERE pr."tenantId" = t.id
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

  const report = {
    paidTenants: paidTenants.length,
    byPlan: {},
    grants: [],
    exceptions: [],
  };

  for (const tenant of paidTenants) {
    const planSlug = String(tenant.planSlug || "").toLowerCase();
    const expiresAt = expiryOrYear(tenant.subscriptionExpiresAt);
    const note = `Migrated from ${planSlug} subscription during plan removal`;

    report.byPlan[planSlug] = (report.byPlan[planSlug] || 0) + 1;

    const grant = async (featureKey) => {
      await upsertPlanActivation({
        tenantId: tenant.tenantId,
        featureKey,
        expiresAt,
        note,
      });
      report.grants.push({ slug: tenant.slug, planSlug, featureKey });
    };

    await grant(PREMIUM_STOREFRONT_KEY);

    if (planSlug === "growth") {
      await grant(UNLIMITED_CATALOG_KEY);
      await grant(BOOKINGS_KEY);
    } else {
      /*
       * Business (and any other paid plan) gets the capped catalog tier.
       * If a tenant already exceeds the cap, keep unlimited instead of
       * silently capping their live catalogue.
       */
      if (Number(tenant.productCount || 0) > 250) {
        await grant(UNLIMITED_CATALOG_KEY);
        report.exceptions.push({
          slug: tenant.slug,
          planSlug,
          reason: `Kept unlimitedCatalog: ${tenant.productCount} products exceed the 250 cap`,
        });
      } else {
        await grant(CATALOG_250_KEY);
        await deactivatePlanActivation({
          tenantId: tenant.tenantId,
          featureKey: UNLIMITED_CATALOG_KEY,
          note: "Replaced by catalog250 during plan removal",
        });
      }
    }
  }

  /*
   * Legacy storefrontPro rows that are still active but belong to a tenant
   * without a paid subscription: preserve their premium storefront access.
   * Deactivated rows stay off - the tenant or an admin turned them off.
   */
  const { rows: legacyActive } = await client.query(`
    SELECT fa."tenantId", t.slug, fa."expiresAt"
    FROM feature_activations fa
    INNER JOIN tenants t ON t.id = fa."tenantId"
    WHERE fa."featureKey" = 'storefrontPro'
      AND fa.status = 'active'
  `);

  const paidIds = new Set(paidTenants.map((tenant) => tenant.tenantId));

  for (const legacy of legacyActive) {
    if (paidIds.has(legacy.tenantId)) continue;

    const expiresAt = expiryOrYear(legacy.expiresAt);
    const note =
      "Migrated from legacy storefrontPro activation during plan removal";

    await upsertPlanActivation({
      tenantId: legacy.tenantId,
      featureKey: PREMIUM_STOREFRONT_KEY,
      expiresAt,
      note,
    });
    await upsertPlanActivation({
      tenantId: legacy.tenantId,
      featureKey: CATALOG_250_KEY,
      expiresAt,
      note,
    });

    report.grants.push({
      slug: legacy.slug,
      planSlug: "legacy-storefrontPro",
      featureKey: PREMIUM_STOREFRONT_KEY,
    });
    report.grants.push({
      slug: legacy.slug,
      planSlug: "legacy-storefrontPro",
      featureKey: CATALOG_250_KEY,
    });
  }

  /* Retire the legacy key so nothing can read it as a live entitlement. */
  await client.query(`
    UPDATE feature_activations
    SET
      status = 'deactivated',
      "updatedAt" = $1,
      "adminNote" = 'Retired legacy storefrontPro key during plan removal'
    WHERE "featureKey" = 'storefrontPro'
      AND status = 'active'
  `, [now]);

  /*
   * Rebuild the denormalised mirror the sidebar and gating code read.
   * Includes base features, exactly like getActiveFeatures().
   */
  await client.query(`
    UPDATE tenants t
    SET "enabledModules" = COALESCE((
      SELECT jsonb_agg(key ORDER BY key)
      FROM (
        SELECT f.key
        FROM features f
        WHERE f."isBase" = true
          AND f.status <> 'disabled'

        UNION

        SELECT fa."featureKey" AS key
        FROM feature_activations fa
        WHERE fa."tenantId" = t.id
          AND fa.status = 'active'
          AND (
            fa."expiresAt" IS NULL
            OR fa."expiresAt"::timestamptz > NOW()
          )
          AND NOT EXISTS (
            SELECT 1
            FROM features disabled
            WHERE disabled.key = fa."featureKey"
              AND disabled.status = 'disabled'
          )
      ) active
    ), '[]'::jsonb)
  `);

  const { rows: after } = await client.query(`
    SELECT
      t.slug,
      t."enabledModules"
    FROM tenants t
    ORDER BY t.slug
  `);

  console.log("\nMigration report");
  console.log("----------------");
  console.log(`Paid tenants: ${report.paidTenants}`);
  console.log(`By plan: ${JSON.stringify(report.byPlan)}`);
  console.log(`Grants: ${report.grants.length}`);
  for (const grant of report.grants) {
    console.log(`  ${grant.slug}: ${grant.featureKey} (${grant.planSlug})`);
  }
  if (report.exceptions.length) {
    console.log("Exceptions:");
    for (const exception of report.exceptions) {
      console.log(`  ${exception.slug}: ${exception.reason}`);
    }
  }
  console.log("\nTenant enabledModules:");
  for (const row of after) {
    console.log(`  ${row.slug}: ${JSON.stringify(row.enabledModules)}`);
  }

  if (apply) {
    await client.query("COMMIT");
    console.log("\nCommitted.");
  } else {
    await client.query("ROLLBACK");
    console.log("\nRolled back (dry run). Re-run with --apply to commit.");
  }
}

main()
  .catch(async (error) => {
    console.error("Migration failed:", error);
    try {
      await client.query("ROLLBACK");
    } catch {
      /* ignore rollback failure */
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end();
  });
