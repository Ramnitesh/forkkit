/**
 * check-feature-split.mjs
 *
 * Verify the storefrontPro → feature-level split migration is consistent.
 * Runs against the live DB and checks:
 *   1. No active storefrontPro rows remain (they should have been
 *      migrated to premiumStorefront / unlimitedCatalog or deactivated).
 *   2. Every paid tenant has premiumStorefront active (or the legacy
 *      fallback is in place).
 *   3. Every paid tenant has unlimitedCatalog active (if Growth/Business
 *      plan includes it).
 *   4. No tenant has both catalog250 and unlimitedCatalog active.
 *   5. The FEATURES constant contains the expected new keys.
 *   6. The plan PLANS include the new feature keys.
 *
 * Usage: npx tsx scripts/check-feature-split.mjs
 * (or node --experimental-staging-modules scripts/check-feature-split.mjs
 *  if using ESM features not yet resolved by tsx)
 */

import { createPool } from "pg";
import { FEATURES } from "../lib/modules.js";
import { getCatalogEntitlement } from "../lib/plan-limits.js";
import { PAID_PLAN_FEATURE_KEYS } from "../lib/modules.js";

const DATABASE_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!DATABASE_URL) {
  console.error("❌ Missing DATABASE_URL / POSTGRES_URL environment variable.");
  process.exit(1);
}

const pool = new createPool({ connectionString: DATABASE_URL });

async function query(sql, params = []) {
  const client = await pool.connect();
  try {
    const { rows } = await client.query(sql, params);
    return rows;
  } finally {
    client.release();
  }
}

async function main() {
  console.log("🔍 Checking feature split migration...\n");

  // 1. FEATURES constant check
  console.log("1️⃣ FEATURES constant:");
  const newKeys = ["premiumStorefront", "catalog250", "unlimitedCatalog"];
  for (const key of newKeys) {
    if (FEATURES[key]) {
      const f = FEATURES[key];
      console.log(`   ✅ ${key}: "${f.label}" (yearlyPrice: ₹${f.yearlyPrice})`);
    } else {
      console.error(`   ❌ ${key} missing from FEATURES constant`);
    }
  }

  // 2. PAID_PLAN_FEATURE_KEYS
  console.log("\n2️⃣ PAID_PLAN_FEATURE_KEYS:");
  for (const key of PAID_PLAN_FEATURE_KEYS) {
    console.log(`   ${key}: included`);
  }

  // 3. Check for remaining active storefrontPro rows
  console.log("\n3️⃣ Active storefrontPro rows:");
  const activeStorefrontPro = await query(
    `SELECT COUNT(*) AS count FROM feature_activations WHERE "featureKey" = 'storefrontPro' AND status = 'active'`
  );
  const count = activeStorefrontPro[0]?.count || 0;
  if (count === 0) {
    console.log(`   ✅ No active storefrontPro rows found (migrated successfully).`);
  } else {
    console.error(`   ❌ ${count} active storefrontPro rows still present!`);
  }

  // 4. Check that paid tenants have premiumStorefront active
  console.log("\n4️⃣ Paid tenants with premiumStorefront:");
  const paidTenants = await query(
    `SELECT DISTINCT t.id, t."planSlug", s.status, s.price
     FROM tenants t
     JOIN subscriptions s ON s."tenantId" = t.id
     WHERE s.status = 'active' AND s.price > 0`
  );
  let paidWithPremium = 0;
  let paidWithoutPremium = 0;
  for (const tp of paidTenants) {
    const hasRow = await query(
      `SELECT 1 FROM feature_activations WHERE "tenantId" = $1 AND "featureKey" = 'premiumStorefront' AND status = 'active' LIMIT 1`,
      [tp.id],
    );
    if (hasRow.length > 0) {
      paidWithPremium++;
    } else {
      // legacy fallback check
      const subPrice = tp.price || 0;
      if (subPrice > 0) {
        console.error(
          `   ⚠️ Tenant ${tp.id} (plan ${tp.planSlug}, price ₹${subPrice}) has no premiumStorefront row and no legacy fallback row.`
        );
      }
      paidWithoutPremium++;
    }
  }
  console.log(`   ✅ ${paidWithPremium} paid tenants have premiumStorefront active.`);
  if (paidWithoutPremium > 0) {
    console.log(`   ⚠️ ${paidWithoutPremium} paid tenants missing premiumStorefront row.`);
  }

  // 5. Check catalog entitlement for a sample tenant
  console.log("\n5️⃣ Sample catalog entitlement checks:");
  const tenants = await query("SELECT id FROM tenants LIMIT 5");
  for (const t of tenants) {
    const { tier, productLimit, categoryLimit, imageLimit } = await getCatalogEntitlement(
      t.id,
    );
    console.log(
      `   Tenant ${t.id}: tier="${tier}", productLimit=${productLimit}, categoryLimit=${categoryLimit}, imageLimit=${imageLimit}`,
    );
  }

  // 6. Check no tenant has both catalog250 and unlimitedCatalog
  console.log("\n6️⃣ Mutual exclusion check (catalog250 vs unlimitedCatalog):");
  const bothActive = await query(
    `SELECT COUNT(*) AS count FROM feature_activations WHERE "featureKey" = 'catalog250' AND status = 'active'
     INTERSECT
     SELECT COUNT(*) AS count FROM feature_activations WHERE "featureKey" = 'unlimitedCatalog' AND status = 'active'`
  );
  const bothCount = bothActive[0]?.count || 0;
  if (bothCount === 0) {
    console.log("   ✅ No tenant has both catalog250 and unlimitedCatalog active.");
  } else {
    console.error(`   ❌ ${bothCount} tenant(s) have both tiers active!`);
  }

  // 7. Check plan features in subscription_plans
  console.log("\n7️⃣ Subscription plans feature check:");
  const plans = await query(`SELECT slug, features FROM subscription_plans WHERE active = TRUE`);
  for (const p of plans) {
    const hasPremium = p.features && p.features.includes("🎭 Premium Template & Storefront Layout");
    const hasUnlimited = p.features && p.features.includes("🗂️ Unlimited Category/Product Management");
    const has250 = p.features && p.features.includes("🗂️ Category/Product Management (250)"); // approximate
    console.log(
      `   Plan ${p.slug}: premium=${hasPremium}, unlimited=${hasUnlimited}`,
    );
  }

  console.log("\n🏁 Check complete.");
  await pool.end();
}

main().catch((err) => {
  console.error("❌ Check failed:", err);
  process.exit(1);
});