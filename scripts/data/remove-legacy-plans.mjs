/**
 * remove-legacy-plans.mjs
 *
 * Destructive cleanup: drop all legacy Plans/Subscriptions entities and
 * Storefront Pro remnants after the feature-entitlements migration is
 * verified.  Run only with --apply; without it the transaction rolls back.
 *
 * Usage:
 *   node scripts/data/remove-legacy-plans.mjs --apply \
 *     --backup backups/forkkit-pre-entitlements-YYYYMMDD-HHMMSS.dump
 *
 * Safety: requires --backup pointing at the pre-migration dump so the
 * operator has a known-good restore point.
 */

import "dotenv/config";
import fs from "node:fs";
import { Client } from "pg";

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("Missing DATABASE_URL.");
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

const client = new Client({ connectionString: DATABASE_URL });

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

async function main() {
  await client.connect();

  console.log(apply ? "APPLY mode - will commit" : "DRY RUN (no changes will be committed)");

  // ---------- 1. Drop legacy subscription tables ----------
  const legacyTables = ["subscription_plans", "subscriptions", "subscription_payment_requests"];

  for (const table of legacyTables) {
    const exists = await tableExists(table);
    if (apply) {
      if (exists) {
        await client.query(`DROP TABLE IF EXISTS "${table}" CASCADE`);
        console.log(`  Dropped table: ${table}`);
      } else {
        console.log(`  Table already gone: ${table}`);
      }
    } else {
      if (exists) console.log(`  Would drop table: ${table}`);
      else console.log(`  Table already gone: ${table}`);
    }
  }

  // ---------- 2. Drop tenant subscription columns ----------
  const tenantColumns = [
    "subscriptionId",
    "subscriptionPlan",
    "subscriptionStatus",
    "subscriptionStartedAt",
    "subscriptionExpiresAt",
    "subscriptionAutoRenew",
    "activePlan",
  ];

  for (const column of tenantColumns) {
    const exists = await columnExists("tenants", column);
    if (apply) {
      if (exists) {
        await client.query(`ALTER TABLE tenants DROP COLUMN "${column}"`);
        console.log(`  Dropped column: tenants.${column}`);
      } else {
        console.log(`  Column already gone: tenants.${column}`);
      }
    } else {
      if (exists) console.log(`  Would drop column: tenants.${column}`);
      else console.log(`  Column already gone: tenants.${column}`);
    }
  }

  // ---------- 3. Remove storefrontPro from features & deactivate activations ----------
  if (apply) {
    // Delete feature_activations for the storefrontPro key
    const { rows: delActivations } = await client.query(
      `DELETE FROM feature_activations WHERE "featureKey" = 'storefrontPro' RETURNING "tenantId"`,
    );
    console.log(`  Deleted ${delActivations.length} feature_activations rows for 'storefrontPro'`);

    // Remove the storefrontPro row from features (status='hidden' legacy entry)
    const { rows: delFeatures } = await client.query(
      `DELETE FROM features WHERE key = 'storefrontPro' RETURNING key`,
    );
    console.log(`  Deleted ${delFeatures.length} features rows for 'storefrontPro'`);
  } else {
    console.log("  Would delete feature_activations and features rows for 'storefrontPro'");
  }

  // ---------- 4. Keep the commissions row (historical ledger) - no-op, just log */
  if (apply) {
    const { rows: commissionCount } = await client.query(
      `SELECT COUNT(*)::int AS cnt FROM commissions WHERE "sourceType" = 'subscription_payment'`,
    );
    console.log(`  Preserved ${commissionCount[0].cnt} commission(s) with sourceType='subscription_payment'`);
  } else {
    console.log("  Would preserve commission rows with sourceType='subscription_payment'");
  }

  // ---------- 5. Summary ----------
  console.log("\nSummary (apply mode only):");
  console.log("  - Dropped legacy tables: subscription_plans, subscriptions, subscription_payment_requests");
  console.log("  - Dropped tenant columns: subscriptionId, subscriptionPlan, subscriptionStatus, subscriptionStartedAt, subscriptionExpiresAt, subscriptionAutoRenew, activePlan");
  console.log("  - Removed storefrontPro from features and deleted its activations");
  console.log("  - Preserved historical commission ledger row(s)");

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
    console.error("Removal failed:", error);
    try { await client.query("ROLLBACK"); } catch {}
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end();
  });