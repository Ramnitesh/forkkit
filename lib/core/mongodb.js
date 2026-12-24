
/*
 * NOTE: the .js extension matters here - lib/core/mongodb.js is imported by
 * lib/seed/seed.js, which runs under bare Node ESM ("npm run seed"), where
 * extensionless specifiers do not resolve. Webpack is happy either way.
 */
import { ensureGroupNameIndex } from "../growth/membership-group-names.js";
import { ensureWalletMembershipLink } from "../growth/membership-wallet-link.js";
import {
  FEATURES,
  PREMIUM_STOREFRONT_KEY,
  UNLIMITED_CATALOG_KEY,
  STOREFRONT_PRO_KEY,
} from "../business/modules.js";
import { createPool } from "./db-pool.mjs";
import { backfillBookings } from "../bookings/bookings.js";
import { backfillProductSlugs, migrateProductSlugs } from "../catalog/product-slug.js";

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;

if (!connectionString) {
  throw new Error("Missing DATABASE_URL or POSTGRES_URL environment variable.");
}

/* =========================================================
   GLOBAL POOL CACHE
========================================================= */

let cached = global._pgPool;

if (!cached) {
  cached = global._pgPool = {
    pool: null,
    schemaPromise: null,
  };
}

/* =========================================================
   DATABASE
========================================================= */

export function getDb() {
  if (!cached.pool) {
    cached.pool = createPool(connectionString);
  }

  return cached.pool;
}

export function getDbRuntimeMetrics() {
  return {
    initialized: Boolean(cached.pool),
    pool: cached.pool
      ? {
          total: Number(cached.pool.totalCount || 0),
          idle: Number(cached.pool.idleCount || 0),
          waiting: Number(cached.pool.waitingCount || 0),
          max: Number(cached.pool.options?.max || 0),
        }
      : null,
  };
}

/* =========================================================
   HELPERS
========================================================= */

async function columnExists(db, tableName, columnName) {
  const result = await db.query(
    `
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = $1
          AND column_name = $2
      ) AS exists
    `,
    [tableName, columnName],
  );

  return Boolean(result.rows[0]?.exists);
}

async function tableExists(db, tableName) {
  const result = await db.query(
    `
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = current_schema()
          AND table_name = $1
      ) AS exists
    `,
    [tableName],
  );

  return Boolean(result.rows[0]?.exists);
}

async function addColumnIfMissing(db, tableName, columnName, definition) {
  await db.query(`
    ALTER TABLE "${tableName}"
    ADD COLUMN IF NOT EXISTS "${columnName}" ${definition}
  `);
}

/* =========================================================
   SAFE COLUMN RENAME
========================================================= */

async function renameColumnIfNeeded(db, tableName, oldColumn, newColumn) {
  const oldExists = await columnExists(db, tableName, oldColumn);

  const newExists = await columnExists(db, tableName, newColumn);

  if (!oldExists && !newExists) {
    return;
  }

  if (oldExists && !newExists) {
    await db.query(`
      ALTER TABLE "${tableName}"
      RENAME COLUMN "${oldColumn}" TO "${newColumn}"
    `);
    return;
  }

  if (!oldExists && newExists) {
    return;
  }

  /*
   * Both exist.
   *
   * Copy old data into new column where appropriate,
   * then remove the old duplicate.
   */
  if (oldExists && newExists) {
    console.warn(
      `⚠️ Both ${tableName}.${oldColumn} and ${tableName}.${newColumn} exist. Merging...`,
    );

    await db.query(`
      UPDATE "${tableName}"
      SET "${newColumn}" = "${oldColumn}"
      WHERE "${newColumn}" IS NULL
        AND "${oldColumn}" IS NOT NULL
    `);

    await db.query(`
      ALTER TABLE "${tableName}"
      DROP COLUMN "${oldColumn}"
    `);
  }
}

/* =========================================================
   SAFE TABLE / INDEX / CONSTRAINT RENAME
========================================================= */

/*
 * The customer sharing program used to be "referrals". On older installs the
 * rows live in referral_programs / customer_referrals / referral_codes; newer
 * code creates coupon_programs / customer_coupons / coupon_codes. Depending on
 * the order the schema ran in, either only the old tables exist (rename) or
 * both exist with the new ones empty (copy the rows across, then drop the old
 * table). Both cases are handled here so the migration is safe to re-run.
 */
async function migrateReferralTablesToCoupons(db) {
  const migrations = [
    {
      oldTable: "referral_programs",
      newTable: "coupon_programs",
      copy: `
        INSERT INTO coupon_programs (
          id, "tenantId", "isActive", "sharerRewardAmount",
          "redeemerRewardAmount", "minOrderValue", "attributionWindowDays",
          "qualifiesOn", "requirePaid", "createdAt", "updatedAt"
        )
        SELECT
          id, "tenantId", "isActive", "referrerRewardAmount",
          "referredRewardAmount", "minOrderValue", "attributionWindowDays",
          "qualifiesOn", "requirePaid", "createdAt", "updatedAt"
        FROM referral_programs
        ON CONFLICT DO NOTHING
      `,
    },
    {
      oldTable: "customer_referrals",
      newTable: "customer_coupons",
      copy: `
        INSERT INTO customer_coupons (
          id, "tenantId", "sharerCustomerId", "redeemerCustomerId", code,
          status, "sharerRewardAmount", "redeemerRewardAmount",
          "qualifyingOrderId", "qualifyingOrderType", "qualifyingOrderTotal",
          "redeemedAt", "expiresAt", "qualifiedAt", "sharerCreditedAt",
          "redeemerCreditedAt", "rejectReason", "createdAt", "updatedAt",
          "redeemerClawbackedAt", "boundBy", "boundByUserId", "redeemerApplied"
        )
        SELECT
          id, "tenantId", "referrerCustomerId", "referredCustomerId", code,
          status, "referrerRewardAmount", "referredRewardAmount",
          "qualifyingOrderId", "qualifyingOrderType", "qualifyingOrderTotal",
          "referredAt", "expiresAt", "qualifiedAt", "referrerCreditedAt",
          "referredCreditedAt", "rejectReason", "createdAt", "updatedAt",
          "referredClawbackedAt", "boundBy", "boundByUserId", "referredApplied"
        FROM customer_referrals
        ON CONFLICT DO NOTHING
      `,
    },
    {
      oldTable: "referral_codes",
      newTable: "coupon_codes",
      copy: `
        INSERT INTO coupon_codes (
          id, code, "discountType", "discountValue", "maxUses", "usedCount",
          active, "expiresAt", "createdAt"
        )
        SELECT
          id, code, "discountType", "discountValue", "maxUses", "usedCount",
          active, "expiresAt", "createdAt"
        FROM referral_codes
        ON CONFLICT DO NOTHING
      `,
    },
  ];

  for (const { oldTable, newTable, copy } of migrations) {
    const oldExists = await tableExists(db, oldTable);
    const newExists = await tableExists(db, newTable);

    if (!oldExists) continue;

    if (!newExists) {
      await db.query(`ALTER TABLE "${oldTable}" RENAME TO "${newTable}"`);
      continue;
    }

    /*
     * Both exist: an earlier boot created the new table while the rows were
     * still in the old one. Copy them over, then drop the old table so this
     * becomes a no-op on the next run.
     */
    await db.query(copy);
    await db.query(`DROP TABLE IF EXISTS "${oldTable}"`);
  }
}

async function renameIndexIfNeeded(db, oldIndex, newIndex) {
  const oldResult = await db.query(`SELECT to_regclass($1) AS reg`, [
    `public.${oldIndex}`,
  ]);
  const newResult = await db.query(`SELECT to_regclass($1) AS reg`, [
    `public.${newIndex}`,
  ]);

  if (oldResult.rows[0]?.reg && !newResult.rows[0]?.reg) {
    await db.query(`ALTER INDEX "${oldIndex}" RENAME TO "${newIndex}"`);
  }
}

async function renameConstraintIfNeeded(db, tableName, oldName, newName) {
  const oldResult = await db.query(
    `
      SELECT 1
      FROM pg_constraint
      WHERE conname = $1
        AND conrelid = $2::regclass
    `,
    [oldName, tableName],
  );

  if (!oldResult.rows[0]) return;

  const newResult = await db.query(
    `
      SELECT 1
      FROM pg_constraint
      WHERE conname = $1
        AND conrelid = $2::regclass
    `,
    [newName, tableName],
  );

  if (newResult.rows[0]) return;

  await db.query(
    `ALTER TABLE "${tableName}" RENAME CONSTRAINT "${oldName}" TO "${newName}"`,
  );
}

/* =========================================================
   SUBSCRIPTION PLAN MIGRATION
========================================================= */

/*
 * IMPORTANT
 *
 * Older database versions used:
 *
 *     subscription_plans.id TEXT
 *
 * New version uses:
 *
 *     subscription_plans.id UUID
 *
 * PostgreSQL cannot safely cast values such as:
 *
 *     plan_free
 *     plan_basic
 *     plan_pro
 *
 * to UUID.
 *
 * Therefore we migrate through a temporary UUID column.
 *
 * Existing plans are preserved.
 * Existing subscriptions are updated.
 */
async function migrateSubscriptionPlanIds(db) {
  const exists = await tableExists(db, "subscription_plans");

  if (!exists) {
    return;
  }

  const idInfo = await db.query(`
    SELECT
      data_type,
      udt_name
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'subscription_plans'
      AND column_name = 'id'
    LIMIT 1
  `);

  if (!idInfo.rows[0]) {
    return;
  }

  const dataType = idInfo.rows[0].data_type;
  const udtName = idInfo.rows[0].udt_name;

  /*
   * Already UUID.
   */
  if (dataType === "uuid" || udtName === "uuid") {
    return;
  }

  /*
   * Create temporary UUID mapping column.
   */
  await addColumnIfMissing(db, "subscription_plans", "__new_id", "UUID");

  /*
   * Generate UUIDs for all existing plans.
   */
  await db.query(`
    UPDATE subscription_plans
    SET "__new_id" = gen_random_uuid()
    WHERE "__new_id" IS NULL
  `);

  /*
   * subscriptions.planId currently references the old
   * text ID, so temporarily remove the FK.
   */
  if (await tableExists(db, "subscriptions")) {
    const constraints = await db.query(`
      SELECT
        tc.constraint_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
       AND tc.table_schema = kcu.table_schema
      WHERE tc.table_schema = current_schema()
        AND tc.table_name = 'subscriptions'
        AND tc.constraint_type = 'FOREIGN KEY'
        AND kcu.column_name = 'planId'
    `);

    for (const row of constraints.rows) {
      await db.query(`
        ALTER TABLE subscriptions
        DROP CONSTRAINT IF EXISTS "${row.constraint_name}"
      `);
    }
  }

  /*
   * Payment requests may already exist.
   * Remove its old FK as well.
   */
  if (await tableExists(db, "subscription_payment_requests")) {
    const constraints = await db.query(`
      SELECT
        tc.constraint_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
       AND tc.table_schema = kcu.table_schema
      WHERE tc.table_schema = current_schema()
        AND tc.table_name = 'subscription_payment_requests'
        AND tc.constraint_type = 'FOREIGN KEY'
        AND kcu.column_name = 'planId'
    `);

    for (const row of constraints.rows) {
      await db.query(`
        ALTER TABLE subscription_payment_requests
        DROP CONSTRAINT IF EXISTS "${row.constraint_name}"
      `);
    }
  }

  /*
   * Convert subscriptions.planId using the mapping.
   */
  if (await tableExists(db, "subscriptions")) {
    const planIdInfo = await db.query(`
      SELECT data_type, udt_name
      FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'subscriptions'
        AND column_name = 'planId'
      LIMIT 1
    `);

    if (planIdInfo.rows[0]) {
      await addColumnIfMissing(db, "subscriptions", "__new_plan_id", "UUID");

      await db.query(`
        UPDATE subscriptions s
        SET "__new_plan_id" = p."__new_id"
        FROM subscription_plans p
        WHERE s."planId"::text = p.id::text
          AND s."__new_plan_id" IS NULL
      `);
    }
  }

  /*
   * Convert payment request planId.
   */
  if (await tableExists(db, "subscription_payment_requests")) {
    const paymentPlanColumn = await columnExists(
      db,
      "subscription_payment_requests",
      "planId",
    );

    if (paymentPlanColumn) {
      await addColumnIfMissing(
        db,
        "subscription_payment_requests",
        "__new_plan_id",
        "UUID",
      );

      await db.query(`
        UPDATE subscription_payment_requests r
        SET "__new_plan_id" = p."__new_id"
        FROM subscription_plans p
        WHERE r."planId"::text = p.id::text
          AND r."__new_plan_id" IS NULL
      `);
    }
  }

  /*
   * Replace subscription_plans primary key.
   */
  const pkResult = await db.query(`
    SELECT constraint_name
    FROM information_schema.table_constraints
    WHERE table_schema = current_schema()
      AND table_name = 'subscription_plans'
      AND constraint_type = 'PRIMARY KEY'
  `);

  for (const row of pkResult.rows) {
    await db.query(`
      ALTER TABLE subscription_plans
      DROP CONSTRAINT IF EXISTS "${row.constraint_name}"
    `);
  }

  await db.query(`
    ALTER TABLE subscription_plans
    DROP COLUMN id
  `);

  await db.query(`
    ALTER TABLE subscription_plans
    RENAME COLUMN "__new_id" TO id
  `);

  await db.query(`
    ALTER TABLE subscription_plans
    ADD PRIMARY KEY (id)
  `);

  /*
   * Replace subscriptions.planId.
   */
  if (await tableExists(db, "subscriptions")) {
    await db.query(`
      ALTER TABLE subscriptions
      DROP COLUMN "planId"
    `);

    await db.query(`
      ALTER TABLE subscriptions
      RENAME COLUMN "__new_plan_id" TO "planId"
    `);
  }

  /*
   * Replace payment request planId.
   */
  if (await tableExists(db, "subscription_payment_requests")) {
    const hasTempColumn = await columnExists(
      db,
      "subscription_payment_requests",
      "__new_plan_id",
    );

    if (hasTempColumn) {
      await db.query(`
        ALTER TABLE subscription_payment_requests
        DROP COLUMN "planId"
      `);

      await db.query(`
        ALTER TABLE subscription_payment_requests
        RENAME COLUMN "__new_plan_id" TO "planId"
      `);
    }
  }

  /*
   * Recreate foreign keys.
   */
  if (await tableExists(db, "subscriptions")) {
    await db.query(`
      ALTER TABLE subscriptions
      ADD CONSTRAINT subscriptions_plan_id_fkey
      FOREIGN KEY ("planId")
      REFERENCES subscription_plans(id)
      ON DELETE RESTRICT
    `);
  }

  if (await tableExists(db, "subscription_payment_requests")) {
    await db.query(`
      ALTER TABLE subscription_payment_requests
      ADD CONSTRAINT subscription_payment_requests_plan_id_fkey
      FOREIGN KEY ("planId")
      REFERENCES subscription_plans(id)
      ON DELETE RESTRICT
    `);
  }
}

/* =========================================================
   FEATURE CATALOG SEED
========================================================= */

/*
 * Copy the FEATURES constant from lib/business/modules.js into the `features`
 * table on first boot.
 *
 * Deliberately INSERT ... ON CONFLICT DO NOTHING - never an UPDATE.
 * Admin price and availability edits are the source of truth once a
 * row exists. (subscription_plans used to be re-seeded with a blind
 * UPDATE on every boot, silently reverting admin edits; this is the
 * fix.)
 *
 * customerLogin is the free base feature: always on for every tenant,
 * never purchasable, price pinned at 0.
 */
async function seedFeatureCatalog(db) {
  /*
   * Null means "unlimited" and must not be coerced to 0 by Number(null).
   */
  const seedLimit = (value) => {
    if (value === null || value === undefined || value === "") return null;

    const limit = Number(value);

    return Number.isFinite(limit) ? Math.trunc(limit) : null;
  };

  const entries = Object.values(FEATURES).map((feature, index) => ({
    key: feature.key,
    label: feature.label,
    description: feature.description || null,
    icon: feature.icon || null,
    yearlyPrice: Number(feature.yearlyPrice || 0),
    isBase: feature.key === "customerLogin",
    sortOrder: index,
    /* Legacy card never appears as purchasable. */
    status: feature.key === "storefrontPro" ? "hidden" : "available",
    productLimit: seedLimit(feature.productLimit),
    categoryLimit: seedLimit(feature.categoryLimit),
    imageLimit: seedLimit(feature.imageLimit),
  }));

  for (const entry of entries) {
    await db.query(
      `
        INSERT INTO features (
          key, label, description, icon,
          "yearlyPrice", status, "isBase", "sortOrder",
          "productLimit", "categoryLimit", "imageLimit", "updatedAt"
        )
        VALUES ($1, $2, $3, $4, $5, $11, $6, $7, $8, $9, $10, NOW()::text)
        ON CONFLICT (key) DO NOTHING
      `,
      [
        entry.key,
        entry.label,
        entry.description,
        entry.icon,
        entry.yearlyPrice,
        entry.isBase,
        entry.sortOrder,
        entry.productLimit,
        entry.categoryLimit,
        entry.imageLimit,
        entry.status,
      ],
    );
  }

  await pruneRetiredFeatures(db);
}

/*
 * Delete catalog rows for feature keys that no longer exist in
 * lib/business/modules.js.
 *
 * seedFeatureCatalog only INSERTs (ON CONFLICT DO NOTHING) so admin
 * edits survive - but that also means removing a key from the FEATURES
 * constant never removes its row. The `features` table is the source of
 * truth for the marketplace, so a retired key stayed purchasable and kept
 * appearing in getFeatureCatalog() / ?action=features even after its code
 * was gone. This is the counterpart that makes removal actually take
 * effect.
 *
 * Retiring a feature cascades to its activations: getActiveFeatures()
 * only filters on features.status = 'disabled', so an orphaned activation
 * row whose catalog row is gone would still resolve as ACTIVE and stay in
 * tenants.enabledModules. Removing both keeps the activation ledger
 * honest.
 *
 * Payment history (feature_payment_requests) and the audit log are
 * deliberately left alone - money collected and admin actions are records
 * of what happened, not live entitlements.
 *
 * Runs unconditionally on every boot and is written to be idempotent.
 * That matters: an early version bailed out when nothing looked retired,
 * which meant a run that failed *after* the deletes but *before* the
 * cache re-sync left tenants.enabledModules stale forever, with no later
 * run able to repair it. The reconciliation below always runs, so the
 * cache converges no matter where a previous attempt stopped.
 */
async function pruneRetiredFeatures(db) {
  const knownKeys = Object.keys(FEATURES);

  const { rows: retired } = await db.query(
    `
      SELECT key
      FROM features
      WHERE NOT (key = ANY($1::text[]))
    `,
    [knownKeys],
  );

  if (retired.length) {
    const keys = retired.map((row) => row.key);

    await db.query(
      `
        DELETE FROM feature_activations
        WHERE "featureKey" = ANY($1::text[])
      `,
      [keys],
    );

    await db.query(
      `
        DELETE FROM features
        WHERE key = ANY($1::text[])
      `,
      [keys],
    );

    console.log(`Retired feature(s) removed from catalog: ${keys.join(", ")}`);
  }

  await reconcileEnabledModules(db, knownKeys);
}

/*
 * Drop catalog keys that no longer exist from tenants.enabledModules.
 *
 * enabledModules is a denormalised mirror of getActiveFeatures() that the
 * sidebar and gating code read directly, so a key retired from the
 * catalog has to be scrubbed from the mirror too or the UI keeps showing a
 * feature nobody can buy or renew.
 *
 * Filtered in JS rather than SQL because the column is a JSONB array of
 * strings and "unknown key" is a set difference against the constant, not
 * an indexed predicate.
 */
async function reconcileEnabledModules(db, knownKeys) {
  const allowed = new Set(knownKeys);

  const { rows: tenants } = await db.query(
    `
      SELECT id, "enabledModules"
      FROM tenants
      WHERE "enabledModules" IS NOT NULL
    `,
  );

  let repaired = 0;

  for (const tenant of tenants) {
    const current = Array.isArray(tenant.enabledModules)
      ? tenant.enabledModules
      : [];

    const kept = current.filter((key) => allowed.has(key));

    if (kept.length === current.length) {
      continue;
    }

    await db.query(
      `
        UPDATE tenants
        SET "enabledModules" = $1::jsonb
        WHERE id = $2
      `,
      [JSON.stringify(kept), tenant.id],
    );

    repaired += 1;
  }

  if (repaired) {
    console.log(
      `Scrubbed retired feature(s) from ${repaired} tenant cache(s).`,
    );
  }
}

/*
 * Bookings and Resources used to be two paid features even though every
 * booking depends on a bookable asset. Fold active Resources entitlements
 * into Bookings before the retired key is pruned from the catalog, otherwise
 * pruneRetiredFeatures() would silently take both away from a tenant that
 * only ever bought Resources.
 *
 * Idempotent: an existing active Bookings row always wins; a deactivated one
 * is revived from the Resources row so a paid tenant keeps what they bought.
 */
async function migrateResourcesFeatureIntoBookings(db) {
  if (
    !(await tableExists(db, "feature_activations")) ||
    !(await tableExists(db, "features")) ||
    !(await tableExists(db, "tenants"))
  ) {
    return;
  }

  /* The catalog seed is INSERT ... DO NOTHING, so refresh the merged copy. */
  await db.query(
    `
      UPDATE features
      SET label = $2,
          description = $3,
          "updatedAt" = NOW()::text
      WHERE key = $1
        AND label = 'Bookings & Appointments'
    `,
    [
      "bookings",
      "Bookings, Appointments & Resources",
      "Bookable resources (tables, rooms, beds, seats) and customer bookings or appointments from your storefront",
    ],
  );

  const { rowCount } = await db.query(
    `
      INSERT INTO feature_activations (
        id, "tenantId", "featureKey", status,
        "startedAt", "expiresAt", amount,
        "paymentType", "paymentRef", "activatedBy",
        source, "adminNote", "createdAt", "updatedAt"
      )
      SELECT
        gen_random_uuid()::text,
        r."tenantId",
        'bookings',
        'active',
        r."startedAt",
        r."expiresAt",
        r.amount,
        r."paymentType",
        r."paymentRef",
        r."activatedBy",
        r.source,
        COALESCE(r."adminNote", 'Migrated from Resources feature'),
        NOW()::text,
        NOW()::text
      FROM feature_activations r
      WHERE r."featureKey" = 'resources'
        AND r.status = 'active'
        AND NOT EXISTS (
          SELECT 1
          FROM feature_activations b
          WHERE b."tenantId" = r."tenantId"
            AND b."featureKey" = 'bookings'
            AND b.status = 'active'
        )
      ON CONFLICT ("tenantId", "featureKey") DO UPDATE
      SET status = EXCLUDED.status,
          "startedAt" = EXCLUDED."startedAt",
          "expiresAt" = EXCLUDED."expiresAt",
          amount = EXCLUDED.amount,
          "paymentType" = EXCLUDED."paymentType",
          "paymentRef" = EXCLUDED."paymentRef",
          "activatedBy" = EXCLUDED."activatedBy",
          source = EXCLUDED.source,
          "adminNote" = EXCLUDED."adminNote",
          "updatedAt" = EXCLUDED."updatedAt"
    `,
  );

  if (rowCount) {
    /* Keep the denormalized cache in step before the old key is pruned. */
    await db.query(`
      UPDATE tenants t
      SET "enabledModules" = CASE
        WHEN t."enabledModules" IS NULL THEN '["bookings"]'::jsonb
        WHEN t."enabledModules" ? 'bookings' THEN t."enabledModules"
        ELSE t."enabledModules" || '["bookings"]'::jsonb
      END
      WHERE EXISTS (
        SELECT 1
        FROM feature_activations fa
        WHERE fa."tenantId" = t.id
          AND fa."featureKey" = 'resources'
          AND fa.status = 'active'
      )
    `);

    console.log(
      `Merged ${rowCount} Resources entitlement(s) into Bookings.`,
    );
  }
}

/* =========================================================
   SUBSCRIPTION PLAN NORMALIZATION
========================================================= */

/*
 * Older versions may have duplicate or obsolete plans.
 *
 * We DO NOT delete them automatically.
 *
 * We only make sure the required slugs exist.
 */
async function seedSubscriptionPlans(db) {
  /*
   * Free
   */
  await db.query(
    `
      INSERT INTO subscription_plans (
        id,
        name,
        slug,
        price,
        "durationDays",
        description,
        features,
        active,
        "createdAt"
      )
      VALUES (
        gen_random_uuid(),
        'Starter',
        'free',
        0,
        NULL,
        'Free Indocia plan',
        $1::jsonb,
        true,
        NOW()::text
      )
      ON CONFLICT (slug) DO NOTHING
    `,
    [
      JSON.stringify([
        "💬 Unlimited WhatsApp orders",
        "♾️ Lifetime Free",
        "🔗 Shareable Store Link",
        "🔔 New Order Notification",
        "📊 Basic Dashboard",
        "🌐 Online Hosting",
        "🛵 Support Multiple Ordering Modes",
        "📱 Scan QR Code For Menu",
        "🎨 Customize Your Storefront Theme",
        "💾 Order History / Export",
        "👤 Customer Login",
      ]),
    ],
  );

  /*
   * Business
   */
  await db.query(
    `
      INSERT INTO subscription_plans (
        id,
        name,
        slug,
        price,
        "durationDays",
        description,
        features,
        active,
        "createdAt"
      )
      VALUES (
        gen_random_uuid(),
        'Business',
        'business',
        999,
        365,
        'Everything you need to grow online',
        $1::jsonb,
        true,
        NOW()::text
      )
      ON CONFLICT (slug) DO NOTHING
    `,
    [
      JSON.stringify([
        "🆓 + Everything in Free",
        "🗂️ Unlimited Category/Product Management",
        "🎭 Premium Template & Storefront Layout",
        "📸 Upto 5 Product Photos",
        "🛠️ On-demand Storefront Customization",
        "🚫 No Ads On Storefront",
        "📞 Quick Support",
        "🤝 Storefront Setup Support & Assistance",
        "👨‍💼 Staff / Team Access",
        "🔐 Role-Based Dashboard Access",
        "📦 Unlimited WhatsApp Order",
        "💳 Customer Wallet & Loyalty",
        "🧾 Invoices",
        "🪑 Bookable Resources",
        "🛫 Multi-Outlet (1 branch)",
      ]),
    ],
  );

  /*
   * Growth
   */
  await db.query(
    `
      INSERT INTO subscription_plans (
        id,
        name,
        slug,
        price,
        "durationDays",
        description,
        features,
        active,
        "createdAt"
      )
      VALUES (
        gen_random_uuid(),
        'Growth',
        'growth',
        1999,
        365,
        'Pro annual plan',
        $1::jsonb,
        true,
        NOW()::text
      )
      ON CONFLICT (slug) DO NOTHING
    `,
    [
      JSON.stringify([
        "🎁 + Everything in Business",
        "💬 WhatsApp Order Automation",
        "🔔 Advanced Order Notifications",
        "💳 Online Payment Integration",
        "🧾 Invoice / Order Receipt",
        "⚡ Priority Support",
        "⭐ Premium Features & Templates",
        "🎥 Product Video Support",
        "📦 Inventory Tracking",
        "🏬 Multi-Outlet (unlimited branches)",
        "📅 Bookings & Appointments",
      ]),
    ],
  );

  /*
   * NOTE: feature lists are seeded by the INSERTs above only.
   *
   * This used to re-run `UPDATE subscription_plans SET features = ...`
   * for free/business/growth on every boot, which silently reverted any
   * edit a platform admin made in /platform/plans. The INSERTs use
   * ON CONFLICT DO NOTHING, so the seeded rows are the bootstrap only
   * and admin edits are the source of truth from then on.
   */

  /*
   * Pay As You Go - a ₹0 base plan where the tenant picks exactly the
   * modules it needs and pays only for those (yearly per-module
   * pricing). Module selection happens on the subscription page; the
   * dashboard nav shows only what is selected.
   */
  await db.query(
    `
      INSERT INTO subscription_plans (
        id,
        name,
        slug,
        price,
        "durationDays",
        description,
        features,
        active,
        "createdAt"
      )
      VALUES (
        gen_random_uuid(),
        'Legacy Free',
        'payg',
        0,
        NULL,
        'Legacy free tier - features are now activated individually on the Features page',
        $1::jsonb,
        false,
        NOW()::text
      )
      ON CONFLICT (slug) DO NOTHING
    `,
    [
      JSON.stringify([
        "🧩 Features are now activated individually on the Features page",
      ]),
    ],
  );
}

/* =========================================================
   ENSURE SCHEMA
========================================================= */

/* =========================================================
   STOREFRONT PRO → FEATURE-LEVEL SPLIT
   ========================================================= */

/*
 * Older paid tenants hold a single `storefrontPro` activation. The
 * product now gates two independent features, so copy every legacy row
 * (active, deactivated or expired) onto the two new keys. This includes
 * deactivated rows on purpose: a tenant who turned Storefront Pro off
 * must not get it back through the paid-subscription fallback below.
 *
 * Tenants with no legacy row but a live paid subscription are the
 * pre-feature generation: materialize both new rows with source 'plan'
 * so their storefront does not change during the migration.
 *
 * The legacy row is kept with status 'deactivated' for audit;
 * feature_activations is a ledger, not a current-state table.
 */
async function migrateStorefrontProSplit(db) {
  if (
    !(await tableExists(db, "feature_activations")) ||
    !(await tableExists(db, "tenants"))
  ) {
    return;
  }

  /* The legacy card must no longer be purchasable. */
  await db.query(
    `
      UPDATE features
      SET status = 'hidden', "updatedAt" = NOW()::text
      WHERE key = $1
        AND status = 'available'
    `,
    [STOREFRONT_PRO_KEY],
  );

  const newKeys = [PREMIUM_STOREFRONT_KEY, UNLIMITED_CATALOG_KEY];

  /*
   * 1. Copy every legacy row, preserving its status and window.
   */
  for (const key of newKeys) {
    await db.query(
      `
        INSERT INTO feature_activations (
          id, "tenantId", "featureKey", status,
          "startedAt", "expiresAt", amount,
          "paymentType", "paymentRef", "activatedBy",
          source, "adminNote",
          "createdAt", "updatedAt"
        )
        SELECT
          gen_random_uuid()::text,
          legacy."tenantId",
          $1,
          CASE
            WHEN legacy.status = 'active'
              AND legacy."expiresAt" IS NOT NULL
              AND legacy."expiresAt"::timestamptz <= NOW()
            THEN 'expired'
            ELSE legacy.status
          END,
          legacy."startedAt",
          legacy."expiresAt",
          legacy.amount,
          legacy."paymentType",
          legacy."paymentRef",
          legacy."activatedBy",
          'plan',
          'Migrated from Storefront Pro',
          NOW()::text,
          NOW()::text
        FROM feature_activations legacy
        WHERE legacy."featureKey" = $2
          AND NOT EXISTS (
            SELECT 1
            FROM feature_activations current
            WHERE current."tenantId" = legacy."tenantId"
              AND current."featureKey" = $1
          )
      `,
      [key, STOREFRONT_PRO_KEY],
    );
  }

  /*
   * 2. Tenants who paid before the old feature existed have no legacy
   *    row at all. Give them a live plan window.
   */
  if (
    (await tableExists(db, "subscriptions")) &&
    (await tableExists(db, "subscription_plans"))
  ) {
    for (const key of newKeys) {
      await db.query(
        `
          INSERT INTO feature_activations (
            id, "tenantId", "featureKey", status,
            "startedAt", "expiresAt", amount,
            "paymentType", "paymentRef", "activatedBy",
            source, "adminNote",
            "createdAt", "updatedAt"
          )
          SELECT
            gen_random_uuid()::text,
            t.id,
            $1,
            'active',
            NOW()::text,
            (NOW() + INTERVAL '365 days')::text,
            0,
            'manual',
            NULL,
            NULL,
            'plan',
            'Backfilled from paid subscription',
            NOW()::text,
            NOW()::text
          FROM tenants t
          INNER JOIN subscriptions s
            ON s."tenantId" = t.id
           AND s.status = 'active'
          INNER JOIN subscription_plans p
            ON p.id = s."planId"
          WHERE p.active = TRUE
            AND p.price > 0
            AND (
              s."expiresAt" IS NULL
              OR s."expiresAt"::timestamptz > NOW()
            )
            AND NOT EXISTS (
              SELECT 1
              FROM feature_activations legacy
              WHERE legacy."tenantId" = t.id
                AND legacy."featureKey" = $2
            )
            AND NOT EXISTS (
              SELECT 1
              FROM feature_activations current
              WHERE current."tenantId" = t.id
                AND current."featureKey" = $1
            )
        `,
        [key, STOREFRONT_PRO_KEY],
      );
    }
  }

  /*
   * 3. Retire the legacy row from live entitlements. Keep it for audit.
   */
  await db.query(
    `
      UPDATE feature_activations
      SET
        status = 'deactivated',
        "adminNote" = COALESCE(
          "adminNote",
          'Migrated to Premium Template + Unlimited Catalog'
        ),
        "updatedAt" = NOW()::text
      WHERE "featureKey" = $1
        AND status IN ('active', 'expired')
    `,
    [STOREFRONT_PRO_KEY],
  );

  /*
   * 4. Replace the retired key in the denormalised mirror. Gating reads
   *    the activations directly, but the sidebar reads this mirror.
   */
  const { rows: tenants } = await db.query(
    `
      SELECT id, "enabledModules"
      FROM tenants
      WHERE "enabledModules" IS NOT NULL
    `,
  );

  for (const tenant of tenants) {
    const current = Array.isArray(tenant.enabledModules)
      ? tenant.enabledModules
      : [];

    if (!current.includes(STOREFRONT_PRO_KEY)) continue;

    const next = Array.from(
      new Set(
        current.flatMap((key) =>
          key === STOREFRONT_PRO_KEY ? newKeys : [key],
        ),
      ),
    );

    await db.query(
      `
        UPDATE tenants
        SET "enabledModules" = $1::jsonb
        WHERE id = $2
      `,
      [JSON.stringify(next), tenant.id],
    );
  }
}

/*
 * Bring the seeded Business / Growth marketing copy in line with the
 * feature split without stomping on admin edits. Only rows that still
 * contain the exact old seeded string are touched.
 */
async function migratePlanFeatureCopy(db) {
  if (!(await tableExists(db, "subscription_plans"))) return;

  const { rows } = await db.query(
    `
      SELECT id, features
      FROM subscription_plans
      WHERE slug = ANY($1::text[])
    `,
    [["business", "growth"]],
  );

  for (const row of rows) {
    const current = Array.isArray(row.features) ? row.features : [];

    if (!current.includes("📸 Unlimited Product Photos")) continue;

    const next = current.map((item) =>
      item === "📸 Unlimited Product Photos"
        ? "📸 Upto 5 Product Photos"
        : item,
    );

    const anchor = next.indexOf("🗂️ Unlimited Category/Product Management");

    if (
      anchor !== -1 &&
      !next.includes("🎭 Premium Template & Storefront Layout")
    ) {
      next.splice(anchor, 0, "🎭 Premium Template & Storefront Layout");
    }

    await db.query(
      `
        UPDATE subscription_plans
        SET features = $1::jsonb
        WHERE id = $2
      `,
      [JSON.stringify(next), row.id],
    );
  }
}

export async function ensureSchema() {
  if (cached.schemaPromise) {
    return cached.schemaPromise;
  }

  cached.schemaPromise = (async () => {
    const db = getDb();

    /*
     * UUID support.
     */
    await db.query(`
      CREATE EXTENSION IF NOT EXISTS pgcrypto
    `);

    /* =====================================================
       REFERRAL → COUPON RENAME (one-time, idempotent)

       Older installs called the customer sharing program
       "referrals". The tables, columns, indexes, constraints and
       persisted keys were renamed to "coupons". Every step is
       guarded so fresh installs skip it and re-runs are safe.
    ===================================================== */

    await migrateReferralTablesToCoupons(db);

    for (const [table, oldColumn, newColumn] of [
      ["customers", "referralCode", "couponCode"],
      ["subscription_payment_requests", "referralCode", "couponCode"],
      ["feature_payment_requests", "referralCode", "couponCode"],
      ["coupon_programs", "referrerRewardAmount", "sharerRewardAmount"],
      ["coupon_programs", "referredRewardAmount", "redeemerRewardAmount"],
      ["customer_coupons", "referrerCustomerId", "sharerCustomerId"],
      ["customer_coupons", "referredCustomerId", "redeemerCustomerId"],
      ["customer_coupons", "referrerRewardAmount", "sharerRewardAmount"],
      ["customer_coupons", "referredRewardAmount", "redeemerRewardAmount"],
      ["customer_coupons", "referrerCreditedAt", "sharerCreditedAt"],
      ["customer_coupons", "referredCreditedAt", "redeemerCreditedAt"],
      ["customer_coupons", "referredClawbackedAt", "redeemerClawbackedAt"],
      ["customer_coupons", "referredApplied", "redeemerApplied"],
      ["customer_coupons", "referredAt", "redeemedAt"],
    ]) {
      if (await tableExists(db, table)) {
        await renameColumnIfNeeded(db, table, oldColumn, newColumn);
      }
    }

    for (const [oldIndex, newIndex] of [
      ["customers_referral_code_idx", "customers_coupon_code_idx"],
      ["referral_programs_tenant_unique", "coupon_programs_tenant_unique"],
      [
        "customer_referrals_referred_unique",
        "customer_coupons_redeemer_unique",
      ],
      ["customer_referrals_referrer_idx", "customer_coupons_sharer_idx"],
      ["customer_referrals_status_idx", "customer_coupons_status_idx"],
      ["referral_codes_active_idx", "coupon_codes_active_idx"],
    ]) {
      await renameIndexIfNeeded(db, oldIndex, newIndex);
    }

    if (await tableExists(db, "customer_coupons")) {
      await renameConstraintIfNeeded(
        db,
        "customer_coupons",
        "customer_referrals_status_check",
        "customer_coupons_status_check",
      );
    }

    /*
     * Persisted module keys: the feature key moved from "referrals"
     * to "coupons". Update the denormalised mirror, the entitlement
     * ledger, pending feature requests and stored staff grants so a
     * renamed module stays enabled and staff keep their access.
     */
    if (await tableExists(db, "products")) {
      await addColumnIfMissing(db, "products", "sku", "text");
    }

    if (await tableExists(db, "tenants")) {
      await db.query(`
        UPDATE tenants
        SET "enabledModules" = (
          SELECT jsonb_agg(
            CASE WHEN element = 'referrals' THEN 'coupons' ELSE element END
          )
          FROM jsonb_array_elements_text("enabledModules") AS element
        )
        WHERE "enabledModules" @> '"referrals"'::jsonb
      `);
    }

    if (await tableExists(db, "feature_activations")) {
      await db.query(`
        UPDATE feature_activations
        SET "featureKey" = 'coupons'
        WHERE "featureKey" = 'referrals'
      `);
    }

    if (await tableExists(db, "feature_payment_requests")) {
      await db.query(`
        UPDATE feature_payment_requests
        SET "featureKeys" = (
          SELECT jsonb_agg(
            CASE WHEN element = 'referrals' THEN 'coupons' ELSE element END
          )
          FROM jsonb_array_elements_text("featureKeys") AS element
        )
        WHERE "featureKeys" @> '"referrals"'::jsonb
      `);
    }

    /*
     * The feature catalog row itself carries the key as its primary key.
     * Rename it only when a "coupons" row does not already exist, so the
     * seed's ON CONFLICT insert cannot clash.
     */
    if (await tableExists(db, "features")) {
      await db.query(`
        UPDATE features
        SET key = 'coupons'
        WHERE key = 'referrals'
          AND NOT EXISTS (SELECT 1 FROM features WHERE key = 'coupons')
      `);
    }

    /* Plan feature bundles list feature keys, so migrate those arrays too. */
    if (await tableExists(db, "subscription_plans")) {
      await db.query(`
        UPDATE subscription_plans
        SET features = (
          SELECT jsonb_agg(
            CASE WHEN element = 'referrals' THEN 'coupons' ELSE element END
          )
          FROM jsonb_array_elements_text(features) AS element
        )
        WHERE features @> '"referrals"'::jsonb
      `);
    }

    if (await tableExists(db, "users")) {
      await db.query(`
        UPDATE users
        SET permissions = (
          SELECT jsonb_agg(
            CASE
              WHEN element = 'referrals' THEN 'coupons'
              WHEN element LIKE 'referrals:%' THEN 'coupons' || substr(element, 10)
              ELSE element
            END
          )
          FROM jsonb_array_elements_text(permissions) AS element
        )
        WHERE permissions @> '"referrals"'::jsonb
           OR permissions::text LIKE '%"referrals:%'
      `);
    }

    /*
     * Wallet ledger reasons carried the old wording. Rewrite them so a
     * customer's statement reads consistently after the rename.
     */
    if (await tableExists(db, "wallet_transactions")) {
      await db.query(`
        UPDATE wallet_transactions
        SET reason = CASE reason
          WHEN 'Referral reward' THEN 'Coupon reward'
          WHEN 'Referral bonus' THEN 'Coupon bonus'
          WHEN 'Referral bonus reversed' THEN 'Coupon bonus reversed'
          ELSE reason
        END
        WHERE reason IN (
          'Referral reward',
          'Referral bonus',
          'Referral bonus reversed'
        )
      `);
    }

    /* =====================================================
       TENANTS
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS tenants (
        id text PRIMARY KEY,
        slug text NOT NULL UNIQUE,
        name text NOT NULL,
        tagline text,
        template text DEFAULT 'bakery',

        logo text,
        banner text,

        "primaryColor" text,
        "accentColor" text,
        "bgTint" text,

        "whatsappNumber" text,
        "whatsappSettings" jsonb,
        "teamSettings" jsonb,
        phone text,
        email text,
        address text,

        "businessHours" jsonb, 

        "deliveryFee" double precision DEFAULT 0,
        "minOrder" double precision DEFAULT 0,
        "prepTimeMins" integer DEFAULT 30,

        "socialLinks" jsonb,

        "seoTitle" text,
        "seoDesc" text,

        "subscriptionId" text,

        "createdAt" TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await addColumnIfMissing(
      db,
      "tenants",
      "template",
      "text DEFAULT 'bakery'",
    );

    await addColumnIfMissing(db, "tenants", "logo", "text");
    await addColumnIfMissing(db, "tenants", "banner", "text");
    await addColumnIfMissing(db, "tenants", "phone", "text");
    await addColumnIfMissing(db, "tenants", "email", "text");
    await addColumnIfMissing(db, "tenants", "address", "text");
    /* Pinpoint captured at signup for future delivery tracking. */
    await addColumnIfMissing(db, "tenants", "location", "jsonb");

    await renameColumnIfNeeded(db, "tenants", "primarycolor", "primaryColor");

    await renameColumnIfNeeded(db, "tenants", "accentcolor", "accentColor");

    await renameColumnIfNeeded(db, "tenants", "bgtint", "bgTint");

    await renameColumnIfNeeded(
      db,
      "tenants",
      "whatsappnumber",
      "whatsappNumber",
    );

    await renameColumnIfNeeded(db, "tenants", "businesshours", "businessHours");

    await renameColumnIfNeeded(db, "tenants", "deliveryfee", "deliveryFee");

    await renameColumnIfNeeded(db, "tenants", "minorder", "minOrder");

    await renameColumnIfNeeded(db, "tenants", "preptimemins", "prepTimeMins");

    await renameColumnIfNeeded(db, "tenants", "sociallinks", "socialLinks");

    await renameColumnIfNeeded(db, "tenants", "seotitle", "seoTitle");

    await renameColumnIfNeeded(db, "tenants", "seodesc", "seoDesc");

    await renameColumnIfNeeded(
      db,
      "tenants",
      "subscriptionid",
      "subscriptionId",
    );

    await addColumnIfMissing(db, "tenants", "primaryColor", "text");

    await addColumnIfMissing(db, "tenants", "accentColor", "text");

    await addColumnIfMissing(db, "tenants", "bgTint", "text");

    await addColumnIfMissing(db, "tenants", "whatsappNumber", "text");

    /*
     * Cart WhatsApp options: an opt-in customisation enquiry button (with its
     * message template) and an auto-redirect after order creation. Null = the
     * defaults (enquiry off, auto-redirect on). See lib/messaging/whatsapp-settings.js.
     */
    await addColumnIfMissing(db, "tenants", "whatsappSettings", "jsonb");

    /*
     * Customer-facing "Prefer a team member?" switch, owned by Team & Staff.
     * Null/absent means hidden. See lib/business/team-settings.js.
     */
    await addColumnIfMissing(db, "tenants", "teamSettings", "jsonb");

    /*
     * Shared resource options (common amenities for every room/table). Owned
     * by the Resources page; see lib/bookings/resource-settings.js.
     */
    await addColumnIfMissing(db, "tenants", "resourceSettings", "jsonb");

    await addColumnIfMissing(db, "tenants", "businessHours", "jsonb");

    await addColumnIfMissing(
      db,
      "tenants",
      "deliveryFee",
      "double precision DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "tenants",
      "minOrder",
      "double precision DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "tenants",
      "prepTimeMins",
      "integer DEFAULT 30",
    );

    await addColumnIfMissing(db, "tenants", "socialLinks", "jsonb");

    await addColumnIfMissing(db, "tenants", "seoTitle", "text");

    await addColumnIfMissing(db, "tenants", "seoDesc", "text");

    await addColumnIfMissing(db, "tenants", "subscriptionId", "text");

    /*
     * Admin-owned active-plan flag. A paid subscription worth keeping
     * does not need another plan or subscription change to get the new
     * Storefront Pro + Unlimited Catalog entitlements: the business
     * owner flips this on and the two new feature rows are materialized
     * from the active plan. Existing paid tenants keep their data, and
     * the paid plan remains authoritative for billing history.
     */
    await addColumnIfMissing(
      db,
      "tenants",
      "activePlan",
      "BOOLEAN DEFAULT false",
    );

    /*
     * New subscription summary fields.
     *
     * Keep these for compatibility with existing application code.
     */
    await addColumnIfMissing(db, "tenants", "subscriptionPlan", "UUID");

    await addColumnIfMissing(
      db,
      "tenants",
      "subscriptionStatus",
      "VARCHAR(30) DEFAULT 'active'",
    );

    await addColumnIfMissing(
      db,
      "tenants",
      "subscriptionStartedAt",
      "TIMESTAMP",
    );

    await addColumnIfMissing(
      db,
      "tenants",
      "subscriptionExpiresAt",
      "TIMESTAMP",
    );

    await addColumnIfMissing(
      db,
      "tenants",
      "subscriptionAutoRenew",
      "BOOLEAN DEFAULT false",
    );

    /*
     * Enabled module keys (jsonb array) resolved from the tenant's
     * current plan. See lib/business/modules.js for the catalog. Stored so the
     * dashboard can show what a tenant has; re-synced on plan change.
     */
    await addColumnIfMissing(db, "tenants", "enabledModules", "jsonb");

    /*
     * Industry-specific signup.
     *
     * `industry` is the public industry slug chosen at signup (e.g.
     * "restaurant", "salon", "hotel") - one of lib/business/industries.js. It is
     * distinct from `template` (the storefront layout slug) so the
     * storefront can resolve a layout from the industry even when several
     * industries share a template.
     *
     * `industrySetup` holds the industry-specific setup answers captured
     * during signup (signature product, delivery flags, ...). Stored as a
     * jsonb blob so new questions can be added without a migration and so
     * future phases (storefront templates, feature activation) can read
     * them. Existing tenants simply have these columns null.
     */
    await addColumnIfMissing(db, "tenants", "industry", "text");
    await addColumnIfMissing(db, "tenants", "industrySetup", "jsonb");

    /*
     * Per-industry storefront product-label overrides. Holds
     * `{ productLabel: { enabled, labels: [label1, label2] } }` (legacy
     * shape: `{ diet, gender }` booleans) overriding the business type's
     * defaults for the product label shown on add/edit, the storefront
     * filter and product cards. See lib/storefront/storefront-settings.js.
     * Null = use the per-industry default.
     */
    await addColumnIfMissing(db, "tenants", "storefrontSettings", "jsonb");

    /*
     * Per-tenant order types: which fulfillment options the POS register and
     * the storefront cart offer. Holds
     * `{ modes: ["dine-in", "pickup", "delivery"] }` (any non-empty subset).
     * See lib/pos/pos-settings.js. Null = the business type's defaults.
     */
    await addColumnIfMissing(db, "tenants", "posSettings", "jsonb");

    /*
     * Per-tenant checkout preferences: whether Cash on Delivery is offered
     * and any instruction shown with it. Holds `{ cod: { enabled, note } }`.
     * See lib/payments/payment-settings.js. Null = the defaults (COD off).
     */
    await addColumnIfMissing(db, "tenants", "paymentSettings", "jsonb");

    /*
     * Per-tenant returns preferences: whether returns are accepted, how many
     * days after delivery a request is allowed, and the policy text shown to
     * customers. Holds `{ enabled, windowDays, policy }`. See
     * lib/business/return-settings.js. Null = the defaults (returns off).
     */
    await addColumnIfMissing(db, "tenants", "returnSettings", "jsonb");

    /*
     * Per-business-type status workflows: the order steps and the booking
     * steps (renamed / hidden / reordered from Settings). Holds
     * `{ orders: [{ key, label, enabled }], bookings: [...],
     * cancelled: { label } }` with canonical keys. See
     * lib/orders/order-status-config.js. Null = the template's defaults.
     */
    await addColumnIfMissing(db, "tenants", "orderStatusSettings", "jsonb");

    /*
     * Per-tenant delivery area and distance pricing. Holds
     * `{ radiusKm, freeRadiusKm, perKmFee, outOfRangeAction,
     *    verificationMode, servicePincodes, note }`. See lib/orders/delivery.js.
     * Null = legacy flat delivery fee (`deliveryFee`) with no radius
     * restriction and industry-default verification.
     */
    await addColumnIfMissing(db, "tenants", "deliverySettings", "jsonb");

    /*
     * Platform access control.
     *
     * status: 'active' (default) or 'suspended'. A suspended tenant
     * keeps every row of data - access is simply refused at every
     * entry point (login, private APIs, storefront, checkout) so the
     * platform admin can revoke and restore at any moment. See
     * lib/auth/tenant-access.js.
     */
    await addColumnIfMissing(
      db,
      "tenants",
      "status",
      "text NOT NULL DEFAULT 'active'",
    );

    await addColumnIfMissing(db, "tenants", "suspendedAt", "text");

    await addColumnIfMissing(db, "tenants", "suspensionReason", "text");

    /*
     * When a store was created. Added without a default first so the
     * migration below can backfill older stores from their earliest
     * recorded activity instead of giving them all the migration time.
     */
    await addColumnIfMissing(db, "tenants", "createdAt", "TIMESTAMPTZ");

    await db.query(`
      CREATE INDEX IF NOT EXISTS tenants_status_idx
      ON tenants(status)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS tenants_created_at_idx
      ON tenants("createdAt" DESC)
    `);

    /*
     * Loyalty settings.
     *
     * pointsRate: points earned per 100 currency units spent (0 = off).
     * pointValue: currency value of one point when redeeming.
     */
    await addColumnIfMissing(
      db,
      "tenants",
      "pointsRate",
      "integer NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "tenants",
      "pointValue",
      "double precision NOT NULL DEFAULT 1",
    );

    /* =====================================================
       CUSTOMERS

       Per-tenant customer accounts (phone-first). Customers log in
       from the storefront with a Supabase phone OTP; the verified
       phone maps to a row here.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS customers (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        phone text NOT NULL,

        name text,

        email text,

        "passwordHash" text,

        "googleId" text,

        "walletBalance" double precision NOT NULL DEFAULT 0,

        points integer NOT NULL DEFAULT 0,

        "lifetimeSpend" double precision NOT NULL DEFAULT 0,

        "membershipTierId" text,

        addresses jsonb DEFAULT '[]'::jsonb,

        "isActive" boolean NOT NULL DEFAULT true,

        "createdAt" text NOT NULL
      )
    `);

    await renameColumnIfNeeded(db, "customers", "tenantid", "tenantId");

    await renameColumnIfNeeded(db, "customers", "passwordhash", "passwordHash");

    await renameColumnIfNeeded(db, "customers", "googleid", "googleId");

    await renameColumnIfNeeded(
      db,
      "customers",
      "walletbalance",
      "walletBalance",
    );

    await renameColumnIfNeeded(
      db,
      "customers",
      "lifetimespend",
      "lifetimeSpend",
    );

    await renameColumnIfNeeded(
      db,
      "customers",
      "membershiptierid",
      "membershipTierId",
    );

    await renameColumnIfNeeded(db, "customers", "isactive", "isActive");

    await renameColumnIfNeeded(db, "customers", "createdat", "createdAt");

    await addColumnIfMissing(
      db,
      "customers",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(db, "customers", "phone", "text NOT NULL");

    await addColumnIfMissing(db, "customers", "name", "text");

    await addColumnIfMissing(db, "customers", "email", "text");

    await addColumnIfMissing(db, "customers", "passwordHash", "text");

    await addColumnIfMissing(db, "customers", "googleId", "text");

    await addColumnIfMissing(
      db,
      "customers",
      "walletBalance",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "customers",
      "points",
      "integer NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "customers",
      "lifetimeSpend",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(db, "customers", "membershipTierId", "text");

    await addColumnIfMissing(
      db,
      "customers",
      "addresses",
      `jsonb DEFAULT '[]'::jsonb`,
    );

    await addColumnIfMissing(
      db,
      "customers",
      "wishlist",
      `jsonb DEFAULT '[]'::jsonb`,
    );

    await addColumnIfMissing(db, "customers", "createdAt", "text");

    /*
     * One customer account per phone per tenant.
     */
    await db.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS customers_tenant_phone_unique
      ON customers("tenantId", phone)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS customers_tenant_idx
      ON customers("tenantId")
    `);

    /*
     * Where the customer came from: 'walkin' (added by the business),
     * 'order', 'booking' (auto-created from a storefront action) or
     * 'signup' (self-registered customer login).
     */
    await addColumnIfMissing(db, "customers", "source", "text");

    await addColumnIfMissing(db, "customers", "lastSeenAt", "text");

    /*
     * Last successful storefront OTP login. Distinct from lastSeenAt,
     * which is stamped by orders/bookings too; this one only moves on a
     * real login and feeds the admin Activity page.
     */
    await addColumnIfMissing(db, "customers", "lastLoginAt", "text");

    await db.query(`
      UPDATE customers SET source = 'walkin' WHERE source IS NULL
    `);

    /*
     * Referral Rewards - this customer's own share code. Per-customer
     * (not one shared program code) so "who shared with whom" stays exact.
     * Nullable: the column is only populated once the tenant has the
     * feature and the customer actually asks for their code.
     *
     * Unrelated to the platform-global `coupon_codes` table further
     * down, which discounts SaaS subscriptions and is not tenant-scoped.
     */
    await addColumnIfMissing(db, "customers", "couponCode", "text");

    await db.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS customers_coupon_code_idx
      ON customers("tenantId", "couponCode")
      WHERE "couponCode" IS NOT NULL
    `);

    /* =====================================================
       CATEGORIES
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id text PRIMARY KEY,

        "tenantId" text
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        name text,

        "orderIndex" integer,

        icon text
      )
    `);

    await renameColumnIfNeeded(db, "categories", "tenantid", "tenantId");

    await renameColumnIfNeeded(db, "categories", "order_index", "orderIndex");

    await addColumnIfMissing(
      db,
      "categories",
      "tenantId",
      `text REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(db, "categories", "orderIndex", "integer");

    await addColumnIfMissing(
      db,
      "categories",
      "customVariants",
      `jsonb DEFAULT '[]'::jsonb`,
    );

    await addColumnIfMissing(
      db,
      "categories",
      "customAddons",
      `jsonb DEFAULT '[]'::jsonb`,
    );

    await addColumnIfMissing(
      db,
      "categories",
      "customFlags",
      `jsonb DEFAULT '{}'::jsonb`,
    );

    await renameColumnIfNeeded(
      db,
      "categories",
      "customvariants",
      "customVariants",
    );

    await renameColumnIfNeeded(
      db,
      "categories",
      "customaddons",
      "customAddons",
    );

    await renameColumnIfNeeded(db, "categories", "customflags", "customFlags");

    /* =====================================================
       PRODUCTS
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS products (
        id text PRIMARY KEY,

        "tenantId" text
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "categoryId" text
          REFERENCES categories(id),

        name text,

        slug text,

        description text,

        images jsonb,

        price double precision,

        "discountPrice" double precision,

        rating double precision,

        badges jsonb,

        available boolean,

        diet text,

        "allowCakeMessage" boolean,

        variants jsonb,

        "variantCombinations" jsonb,

        "variantPricingMode" text,

        addons jsonb,

        /*
         * Optional stock count for retail-style products. NULL means the
         * product is not stock-tracked (food, services), so it is always
         * orderable; 0 means out of stock.
         */
        "stockQty" integer,

        /* Barcode and printable-label preferences belong to the product so
         * staff can search, scan and reprint the same identifier everywhere. */
        barcode text,
        "manufacturingDate" date,
        "expiryDate" date,
        "labelConfig" jsonb
      )
    `);

    await renameColumnIfNeeded(db, "products", "tenantid", "tenantId");

    await renameColumnIfNeeded(db, "products", "categoryid", "categoryId");

    await renameColumnIfNeeded(
      db,
      "products",
      "discountprice",
      "discountPrice",
    );

    await renameColumnIfNeeded(
      db,
      "products",
      "allowcakemessage",
      "allowCakeMessage",
    );

    await addColumnIfMissing(
      db,
      "products",
      "tenantId",
      `text REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(
      db,
      "products",
      "categoryId",
      `text REFERENCES categories(id)`,
    );

    await addColumnIfMissing(
      db,
      "products",
      "discountPrice",
      "double precision",
    );

    await addColumnIfMissing(db, "products", "allowCakeMessage", "boolean");

    await addColumnIfMissing(db, "products", "diet", "text");
    await addColumnIfMissing(db, "products", "variantCombinations", "jsonb");
    await addColumnIfMissing(db, "products", "variantPricingMode", "text");

    await addColumnIfMissing(db, "products", "sku", "text");

    /*
     * Retail stock. Nullable on purpose: a food/service product has no
     * meaningful count, so only products a business chooses to track show
     * an out-of-stock state.
     */
    await addColumnIfMissing(db, "products", "stockQty", "integer");

    await addColumnIfMissing(db, "products", "barcode", "text");
    await addColumnIfMissing(db, "products", "manufacturingDate", "date");
    await addColumnIfMissing(db, "products", "expiryDate", "date");

    await addColumnIfMissing(db, "products", "labelConfig", "jsonb");

    await addColumnIfMissing(db, "products", "slug", "text");
    await addColumnIfMissing(db, "products", "slugAliases", "jsonb");

    await backfillProductSlugs(db);
    await migrateProductSlugs(db);

    /* =====================================================
       USERS
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS users (
        id text PRIMARY KEY,

        "tenantId" text
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        email text UNIQUE,

        "passwordHash" text,

        name text,

        phone text,

        role text,

        "googleId" text
      )
    `);

    await renameColumnIfNeeded(db, "users", "tenantid", "tenantId");

    await renameColumnIfNeeded(db, "users", "passwordhash", "passwordHash");

    await renameColumnIfNeeded(db, "users", "googleid", "googleId");

    await addColumnIfMissing(
      db,
      "users",
      "tenantId",
      `text REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(db, "users", "passwordHash", "text");

    await addColumnIfMissing(db, "users", "phone", "text");

    await addColumnIfMissing(db, "users", "googleId", "text");

    /*
     * Platform admin access (role='admin', no tenantId).
     * null/empty is treated as full access for legacy admins to avoid lockout.
     * Values: ["platform_super_admin"] or specific permission keys.
     */
    await addColumnIfMissing(db, "users", "platformPermissions", "jsonb");

    await db.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS users_google_id_unique
      ON users("googleId")
      WHERE "googleId" IS NOT NULL
    `);

    /*
     * The partner identity for a store owner, when they have one.
     * A user's `phone` stays the store login; the linked partner
     * account carries its own row (and its own unique referral code),
     * so the same number signs into both portals without either table
     * owning the other's number.
     */
    await addColumnIfMissing(db, "users", "partnerAccountId", "text");

    /*
     * Staff support.
     *
     * permissions: jsonb array of module permission keys (staff role
     * only; owner/manager implicitly hold everything).
     * isActive: soft-delete flag so order history stays intact.
     */
    await addColumnIfMissing(db, "users", "permissions", "jsonb");

    await addColumnIfMissing(
      db,
      "users",
      "isActive",
      "boolean NOT NULL DEFAULT true",
    );

    await addColumnIfMissing(db, "users", "createdAt", "text");

    /*
     * Backfill timestamps for users created before this column existed.
     */
    await db.query(`
      UPDATE users
      SET "createdAt" = NOW()::text
      WHERE "createdAt" IS NULL
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS users_tenant_idx
      ON users("tenantId")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS users_email_idx
      ON users(email)
    `);

    /* =====================================================
       ORDERS
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id text PRIMARY KEY,

        "tenantId" text
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "tenantSlug" text,

        customer jsonb,

        mode text,

        "scheduledAt" text,

        occasion text,

        "cakeMessage" text,

        notes text,

        items jsonb,

        subtotal double precision,

        "deliveryFee" double precision,

        total double precision,

        status text,

        "paymentType" text,

        "paymentAmount" double precision DEFAULT 0,

        "paymentStatus" text DEFAULT 'unpaid',

        "createdAt" text
      )
    `);

    await renameColumnIfNeeded(db, "orders", "tenantid", "tenantId");

    await renameColumnIfNeeded(db, "orders", "tenantslug", "tenantSlug");

    await renameColumnIfNeeded(db, "orders", "scheduledat", "scheduledAt");

    await renameColumnIfNeeded(db, "orders", "cakemessage", "cakeMessage");

    await renameColumnIfNeeded(db, "orders", "deliveryfee", "deliveryFee");

    await renameColumnIfNeeded(db, "orders", "createdat", "createdAt");

    await addColumnIfMissing(
      db,
      "orders",
      "tenantId",
      `text REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(db, "orders", "tenantSlug", "text");

    await addColumnIfMissing(db, "orders", "scheduledAt", "text");

    await addColumnIfMissing(db, "orders", "cakeMessage", "text");

    /*
     * trackingNote: free text the business writes for a delivery - most
     * often a courier tracking link (Speedpost, Delhivery, ...) but any
     * note works. Shown to the customer on their order page so they can
     * follow the delivery; kept on the order rather than messaged out so
     * it survives as long as the record does.
     */
    await addColumnIfMissing(db, "orders", "trackingNote", "text");

    await addColumnIfMissing(db, "orders", "deliveryFee", "double precision");

    /*
     * paidItems: the lines that were fully settled at the last successful
     * collection, as [{ key, amount }]. An order stores one payment total,
     * not a payment per line; this snapshot is what lets the register keep
     * the old lines marked paid after new ones (or extra quantities) are
     * added and saved. NULL means the record predates the snapshot, so the
     * register falls back to splitting the collected total itself.
     */
    await addColumnIfMissing(db, "orders", "paidItems", "jsonb");

    await addColumnIfMissing(db, "orders", "paymentType", "text");

    /*
     * paymentMethod: how the CUSTOMER chose to settle at checkout -
     * "whatsapp" (confirm/pay in chat, the default) or "cod" (cash on
     * delivery). Distinct from paymentType/paymentSource, which the
     * business fills in later when it actually takes the money.
     */
    await addColumnIfMissing(db, "orders", "paymentMethod", "text");

    /*
     * Tracks product-level stock changes made when a manually entered order
     * completes. Storefront checkout reserves product stock when the order
     * is placed and is intentionally handled separately.
     */
    await addColumnIfMissing(
      db,
      "orders",
      "productStockDeducted",
      "boolean NOT NULL DEFAULT false",
    );
    await addColumnIfMissing(
      db,
      "orders",
      "productStockDeductions",
      `jsonb NOT NULL DEFAULT '{}'::jsonb`,
    );

    /*
     * paymentReference: the Cashfree order id for an online-paid storefront
     * order. It lets both the customer's Pay Now retry and the webhook find
     * the same order without trusting an id typed by the browser.
     */
    await addColumnIfMissing(db, "orders", "paymentReference", "text");

    /*
     * paymentScreenshot: a storefront customer or the POS operator can attach
     * a screenshot of the UPI payment confirmation. Stored as the Cloudinary
     * URL so both the account order view and the POS order view can show it.
     */
    await addColumnIfMissing(db, "orders", "paymentScreenshot", "text");

    /*
     * paymentSource: which pot settles this record - "membership",
     * "wallet" or "external".
     *
     * Deliberately separate from paymentType, which stays the external
     * rail (UPI / Cash / Card / Other) so the invoice and the customer's
     * order view keep reading a field they already understand and do not
     * have to learn about wallet pots.
     *
     * Defaults to "membership", which is what every record did before
     * this column existed: the membership allowance is drawn when the
     * order completes. Backfilling rather than defaulting to a neutral
     * value is what stops existing member orders from silently losing
     * their credit at completion.
     */
    await addColumnIfMissing(
      db,
      "orders",
      "paymentSource",
      "text NOT NULL DEFAULT 'membership'",
    );

    /*
     * Repair orders paid through hosted checkout before paymentSource was
     * written. "online" is only used by that flow, so it is safe to move those
     * settled rows to the external pot - otherwise the POS treats them as if
     * nothing had been collected. Runs after the column is guaranteed to
     * exist, so a fresh database never fails on this statement.
     */
    await db.query(`
      UPDATE orders
      SET "paymentSource" = 'external'
      WHERE lower(coalesce("paymentType", '')) = 'online'
        AND lower(coalesce("paymentStatus", '')) = 'paid'
        AND lower(coalesce("paymentSource", '')) <> 'external'
    `);

    await addColumnIfMissing(
      db,
      "orders",
      "paymentAmount",
      "double precision DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "orders",
      "paymentStatus",
      "text DEFAULT 'unpaid'",
    );

    await addColumnIfMissing(db, "orders", "createdAt", "text");

    /*
     * Link orders to the logged-in customer account (nullable -
     * guest orders keep working).
     */
    await addColumnIfMissing(
      db,
      "orders",
      "customerId",
      `text REFERENCES customers(id) ON DELETE SET NULL`,
    );

    /*
     * Wallet / loyalty snapshots on the order.
     *
     * walletApplied: amount paid from the customer wallet.
     * pointsRedeemed: points burned as discount.
     * pointsEarned: points awarded when the order completed.
     */
    await addColumnIfMissing(
      db,
      "orders",
      "walletApplied",
      "double precision NOT NULL DEFAULT 0",
    );

    /*
     * membershipWalletPaid: portion of walletApplied that came out of the
     * MEMBERSHIP allowance rather than the customer's general wallet.
     *
     * Both pots are folded into walletApplied for display and for the
     * bill, so an order reads the way the member experiences it. This
     * column exists purely so a refund can be routed back to the pot it
     * came from - returning membership credit to the general wallet
     * would mint spendable cash the customer never paid for.
     *
     * Settled on the non-completed → completed transition and zeroed on
     * completed → anything else. See lib/growth/membership.js.
     */
    await addColumnIfMissing(
      db,
      "orders",
      "membershipWalletPaid",
      "double precision NOT NULL DEFAULT 0",
    );

    /*
     * Discount value applied at checkout (points redemption), kept on
     * the order so invoices can show the billed vs paid split.
     */
    await addColumnIfMissing(
      db,
      "orders",
      "discount",
      "double precision NOT NULL DEFAULT 0",
    );

    /*
     * Staff member assigned to an order/service.
     */
    await addColumnIfMissing(
      db,
      "orders",
      "assignedStaffId",
      `text REFERENCES users(id) ON DELETE SET NULL`,
    );

    /*
     * Membership discount snapshot (₹ value), separate from the
     * points-redemption `discount` so invoices can itemize both.
     * The FK column for membershipPlanId is added after the
     * membership_plans table is created (see MEMBERSHIP PLANS below).
     */
    await addColumnIfMissing(
      db,
      "orders",
      "membershipDiscount",
      "double precision NOT NULL DEFAULT 0",
    );

    /*
     * True once the cancel-time refund effects (membership usage
     * reversal, wallet credit, points restore) have run for this
     * order, so re-entering "cancelled" never double-refunds.
     */
    await addColumnIfMissing(
      db,
      "orders",
      "refundProcessed",
      "boolean NOT NULL DEFAULT false",
    );

    /*
     * Membership application snapshot on the order.
     *
     * membershipApplied:
     *   null    → the customer had no active membership (or legacy
     *             order placed before this column existed)
     *   true    → the member opted in and their discount (if any
     *             eligible items) was computed onto the order
     *   false   → the member declined to deduct from their balance
     * The payment details render "Paid via membership amount" vs
     * "Membership not applied" from this + membershipDiscount.
     *
     * membershipItems: eligible items snapshot
     *   [{ productId, name, qty, amount }] - the scope-aware subset
     *   the discount was computed on, so order details can list
     *   exactly which products were discounted.
     * membershipEligibleAmount: subtotal of those eligible items.
     */
    await addColumnIfMissing(db, "orders", "membershipApplied", "boolean");

    await addColumnIfMissing(db, "orders", "membershipItems", "jsonb");

    await addColumnIfMissing(
      db,
      "orders",
      "membershipEligibleAmount",
      "double precision NOT NULL DEFAULT 0",
    );

    /*
     * POS pricing snapshots. Tax is stored per order because a register
     * can bill at a different rate from another day/outlet; manualDiscount
     * is separate from points `discount` and membershipDiscount so every
     * component can be itemized on the bill.
     */
    await addColumnIfMissing(
      db,
      "orders",
      "manualDiscount",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "orders",
      "taxRate",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "orders",
      "taxAmount",
      "double precision NOT NULL DEFAULT 0",
    );

    /*
     * Split tender rows: [{ method, amount, tendered?, change?, reference? }].
     * A single payment is stored as a one-row array too, so receipts have
     * one shape to render.
     */
    await addColumnIfMissing(
      db,
      "orders",
      "payments",
      "jsonb NOT NULL DEFAULT '[]'::jsonb",
    );

    /*
     * Daily kitchen token. tokenDate is the register's local business date
     * (YYYY-MM-DD); tokenNumber comes from an atomic counter so two
     * terminals never print the same T-04.
     */
    await addColumnIfMissing(db, "orders", "token", "text");

    await addColumnIfMissing(db, "orders", "tokenDate", "text");

    await addColumnIfMissing(db, "orders", "tokenNumber", "integer");

    await db.query(`
      CREATE TABLE IF NOT EXISTS order_token_counters (
        "tenantId" text NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        date text NOT NULL,

        "lastNumber" integer NOT NULL DEFAULT 0,

        "updatedAt" text,

        PRIMARY KEY ("tenantId", date)
      )
    `);

    /* =====================================================
       RESOURCES

       Bookable assets: tables, rooms, beds, seats, parking,
       workstations. Type is free-form (normalized lowercase); zone
       groups them on the storefront picker.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS resources (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        name text NOT NULL,

        type text NOT NULL DEFAULT 'table',

        zone text,

        capacity integer NOT NULL DEFAULT 1,

        "isActive" boolean NOT NULL DEFAULT true,

        "orderIndex" integer NOT NULL DEFAULT 0,

        "createdAt" text NOT NULL
      )
    `);

    await renameColumnIfNeeded(db, "resources", "tenantid", "tenantId");

    await renameColumnIfNeeded(db, "resources", "isactive", "isActive");

    await renameColumnIfNeeded(db, "resources", "orderindex", "orderIndex");

    await renameColumnIfNeeded(db, "resources", "createdat", "createdAt");

    await addColumnIfMissing(
      db,
      "resources",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(db, "resources", "name", "text NOT NULL");

    await addColumnIfMissing(
      db,
      "resources",
      "type",
      "text NOT NULL DEFAULT 'table'",
    );

    await addColumnIfMissing(db, "resources", "zone", "text");

    await addColumnIfMissing(
      db,
      "resources",
      "capacity",
      "integer NOT NULL DEFAULT 1",
    );

    await addColumnIfMissing(
      db,
      "resources",
      "isActive",
      "boolean NOT NULL DEFAULT true",
    );

    await addColumnIfMissing(
      db,
      "resources",
      "orderIndex",
      "integer NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(db, "resources", "createdAt", "text");

    /*
     * Photo gallery shown on the storefront booking page.
     */
    await addColumnIfMissing(
      db,
      "resources",
      "images",
      `jsonb DEFAULT '[]'::jsonb`,
    );

    /*
     * Free-text room/space blurb and the amenity chips shown on the
     * storefront room card. Both are optional - a table or parking spot
     * usually leaves them empty, and the storefront falls back to generic
     * copy in that case.
     */
    await addColumnIfMissing(db, "resources", "description", "text");

    await addColumnIfMissing(
      db,
      "resources",
      "amenities",
      `jsonb DEFAULT '[]'::jsonb`,
    );

    /*
     * How many identical units this resource row represents.
     *
     * Tables/seats default to 1 (one row = one bookable unit, the original
     * behaviour). A room *type* can hold several identical rooms - e.g. one
     * "Deluxe Room" row with stockQty 5 - so availability capacity is the
     * sum of stockQty across the pool, not the number of rows.
     */
    await addColumnIfMissing(
      db,
      "resources",
      "stockQty",
      "integer NOT NULL DEFAULT 1",
    );

    /*
     * Nightly (or per-unit) price for a bookable resource. Menu/table
     * resources leave it at 0; a hotel room type sets its price per
     * night so the storefront can show "₹3,500 / night".
     */
    await addColumnIfMissing(
      db,
      "resources",
      "price",
      "double precision NOT NULL DEFAULT 0",
    );

    await db.query(`
      CREATE INDEX IF NOT EXISTS resources_tenant_idx
      ON resources("tenantId", "isActive", "orderIndex")
    `);

    /*
     * Bookable resource (table/room/bed/seat) reserved by a booking.
     * Added AFTER the resources table exists so the FK is valid.
     */
    await addColumnIfMissing(
      db,
      "orders",
      "resourceId",
      `text REFERENCES resources(id) ON DELETE SET NULL`,
    );

    /*
     * Multi-night stay fields (hotel / guest house).
     *
     * `scheduledAt` stays the check-in datetime ("YYYY-MM-DDTHH:mm:ss",
     * 12:00 PM local by convention). For a stay, `checkOut` is the date
     * ("YYYY-MM-DD") the guest leaves and `nights` is the night count, so
     * availability can block a room for every night in the range instead
     * of a single slot. Both NULL for table/appointment bookings.
     */
    await addColumnIfMissing(db, "orders", "checkOut", "text");

    await addColumnIfMissing(db, "orders", "nights", "integer");

    /* =====================================================
       OUTLETS (Multi-Outlet module)

       Branches under one business. Growth plan = unlimited;
       Business plan = a single outlet. All outletId references on
       other tables are nullable - everything keeps working when a
       business has no outlets at all.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS outlets (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        name text NOT NULL,

        slug text,

        address text,

        phone text,

        "businessHours" jsonb,

        "isActive" boolean NOT NULL DEFAULT true,

        "orderIndex" integer NOT NULL DEFAULT 0,

        "createdAt" text NOT NULL
      )
    `);

    await renameColumnIfNeeded(db, "outlets", "tenantid", "tenantId");

    await renameColumnIfNeeded(db, "outlets", "businesshours", "businessHours");

    await renameColumnIfNeeded(db, "outlets", "isactive", "isActive");

    await renameColumnIfNeeded(db, "outlets", "orderindex", "orderIndex");

    await renameColumnIfNeeded(db, "outlets", "createdat", "createdAt");

    await addColumnIfMissing(
      db,
      "outlets",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(db, "outlets", "name", "text NOT NULL");

    await addColumnIfMissing(db, "outlets", "slug", "text");

    await addColumnIfMissing(db, "outlets", "address", "text");

    await addColumnIfMissing(db, "outlets", "phone", "text");

    await addColumnIfMissing(db, "outlets", "businessHours", "jsonb");

    await addColumnIfMissing(
      db,
      "outlets",
      "isActive",
      "boolean NOT NULL DEFAULT true",
    );

    await addColumnIfMissing(
      db,
      "outlets",
      "orderIndex",
      "integer NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(db, "outlets", "createdAt", "text");

    await db.query(`
      CREATE INDEX IF NOT EXISTS outlets_tenant_idx
      ON outlets("tenantId", "isActive", "orderIndex")
    `);

    /*
     * Outlet scoping columns. NULL = available at every outlet
     * (the default for existing rows).
     */
    await addColumnIfMissing(
      db,
      "products",
      "outletId",
      `text REFERENCES outlets(id) ON DELETE SET NULL`,
    );

    await addColumnIfMissing(
      db,
      "categories",
      "outletId",
      `text REFERENCES outlets(id) ON DELETE SET NULL`,
    );

    await addColumnIfMissing(
      db,
      "orders",
      "outletId",
      `text REFERENCES outlets(id) ON DELETE SET NULL`,
    );

    await addColumnIfMissing(
      db,
      "resources",
      "outletId",
      `text REFERENCES outlets(id) ON DELETE SET NULL`,
    );

    await addColumnIfMissing(
      db,
      "customers",
      "outletId",
      `text REFERENCES outlets(id) ON DELETE SET NULL`,
    );

    await addColumnIfMissing(
      db,
      "users",
      "outletId",
      `text REFERENCES outlets(id) ON DELETE SET NULL`,
    );

    /* =====================================================
       BOOKINGS (Resource → Booking → Order)

       A booking is the time-bound claim on a resource: a table
       reservation, room stay, appointment, seat, parking spot or
       workstation. Orders link back with `orders.bookingId`; a
       booking may exist without an order and may own several orders.

       Scheduling columns stay `text` so the current naive-local
       availability comparisons keep behaving exactly as they do on
       `orders.scheduledAt` / `orders.checkOut`.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS bookings (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "tenantSlug" text,

        "outletId" text
          REFERENCES outlets(id)
          ON DELETE SET NULL,

        "customerId" text
          REFERENCES customers(id)
          ON DELETE SET NULL,

        customer jsonb,

        "resourceId" text
          REFERENCES resources(id)
          ON DELETE SET NULL,

        "assignedStaffId" text
          REFERENCES users(id)
          ON DELETE SET NULL,

        "scheduledAt" text,

        "checkOut" text,

        nights integer,

        guests integer,

        status text NOT NULL DEFAULT 'pending',

        source text,

        "bookingType" text,

        notes text,

        occasion text,

        "paymentStatus" text NOT NULL DEFAULT 'unpaid',
        "paymentAmount" text NOT NULL DEFAULT '0',
        "paymentSource" text,

        "createdBy" text,

        "createdAt" text NOT NULL,

        "updatedAt" text NOT NULL
      )
    `);

    await addColumnIfMissing(
      db,
      "bookings",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(db, "bookings", "tenantSlug", "text");

    await addColumnIfMissing(
      db,
      "bookings",
      "outletId",
      `text REFERENCES outlets(id) ON DELETE SET NULL`,
    );

    await addColumnIfMissing(
      db,
      "bookings",
      "paymentStatus",
      `text NOT NULL DEFAULT 'unpaid'`,
    );

    await addColumnIfMissing(
      db,
      "bookings",
      "paymentAmount",
      `text NOT NULL DEFAULT '0'`,
    );

    await addColumnIfMissing(db, "bookings", "paymentSource", `text`);

    await addColumnIfMissing(
      db,
      "bookings",
      "paymentTotal",
      `text NOT NULL DEFAULT '0'`,
    );

    await addColumnIfMissing(
      db,
      "bookings",
      "customerId",
      `text REFERENCES customers(id) ON DELETE SET NULL`,
    );

    await addColumnIfMissing(db, "bookings", "customer", "jsonb");

    await addColumnIfMissing(
      db,
      "bookings",
      "resourceId",
      `text REFERENCES resources(id) ON DELETE SET NULL`,
    );

    await addColumnIfMissing(
      db,
      "bookings",
      "assignedStaffId",
      `text REFERENCES users(id) ON DELETE SET NULL`,
    );

    await addColumnIfMissing(db, "bookings", "scheduledAt", "text");

    await addColumnIfMissing(db, "bookings", "checkOut", "text");

    await addColumnIfMissing(db, "bookings", "nights", "integer");

    await addColumnIfMissing(db, "bookings", "guests", "integer");

    await addColumnIfMissing(
      db,
      "bookings",
      "status",
      "text NOT NULL DEFAULT 'pending'",
    );

    await addColumnIfMissing(db, "bookings", "source", "text");

    await addColumnIfMissing(db, "bookings", "bookingType", "text");

    await addColumnIfMissing(db, "bookings", "notes", "text");

    await addColumnIfMissing(db, "bookings", "occasion", "text");

    await addColumnIfMissing(db, "bookings", "createdBy", "text");

    await addColumnIfMissing(db, "bookings", "createdAt", "text");

    await addColumnIfMissing(db, "bookings", "updatedAt", "text");

    await db.query(`
      CREATE INDEX IF NOT EXISTS bookings_tenant_schedule_idx
      ON bookings("tenantId", "scheduledAt")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS bookings_resource_schedule_idx
      ON bookings("tenantId", "resourceId", "scheduledAt")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS bookings_staff_schedule_idx
      ON bookings("tenantId", "assignedStaffId", "scheduledAt")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS bookings_customer_idx
      ON bookings("tenantId", "customerId")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS bookings_status_idx
      ON bookings("tenantId", status)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS bookings_outlet_idx
      ON bookings("tenantId", "outletId")
    `);

    /*
     * A booking can hold more than one resource (several tables pushed
     * together, a room plus parking, two treatment chairs). The booking
     * row keeps its first resource in `bookings.resourceId` for older
     * readers; this join table is the authoritative list.
     */
    await db.query(`
      CREATE TABLE IF NOT EXISTS booking_resources (
        "bookingId" text
          NOT NULL
          REFERENCES bookings(id)
          ON DELETE CASCADE,

        "resourceId" text
          NOT NULL
          REFERENCES resources(id)
          ON DELETE CASCADE,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "createdAt" text NOT NULL,

        quantity integer NOT NULL DEFAULT 1,

        PRIMARY KEY ("bookingId", "resourceId")
      )
    `);

    await addColumnIfMissing(
      db,
      "booking_resources",
      "quantity",
      "integer NOT NULL DEFAULT 1",
    );

    await db.query(`
      CREATE INDEX IF NOT EXISTS booking_resources_resource_idx
      ON booking_resources("tenantId", "resourceId")
    `);

    /*
     * The order side of the chain. Nullable so retail, pickup and
     * delivery orders remain standalone; multiple orders may point at
     * the same booking.
     */
    await addColumnIfMissing(
      db,
      "orders",
      "bookingId",
      `text REFERENCES bookings(id) ON DELETE SET NULL`,
    );

    await db.query(`
      CREATE INDEX IF NOT EXISTS orders_tenant_booking_idx
      ON orders("tenantId", "bookingId")
    `);

    /*
     * Backfill existing booking-like orders (mode booking/appointment/
     * reservation, plus legacy scheduled records) into bookings. Safe
     * to re-run; deterministic booking ids make it resumable.
     */
    await backfillBookings(db);

    /*
     * Sync existing single-resource bookings into the join table. This
     * also covers bookings created before `booking_resources` existed.
     */
    await db.query(`
      INSERT INTO booking_resources ("bookingId", "resourceId", "tenantId", "createdAt")
      SELECT id, "resourceId", "tenantId", "createdAt"
      FROM bookings
      WHERE "resourceId" IS NOT NULL
      ON CONFLICT ("bookingId", "resourceId") DO NOTHING
    `);

    /*
     * Staff role / responsibility (e.g. "hair stylist", "kitchen",
     * "front desk") - a free-text tag shown on the team roster.
     */
    await addColumnIfMissing(db, "users", "responsibility", "text");
    await addColumnIfMissing(db, "users", "loginPinHash", "text");
    await addColumnIfMissing(
      db,
      "users",
      "loginPinFailedAttempts",
      "integer NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(db, "users", "loginPinLockedUntil", "timestamptz");

    /* =====================================================
       STAFF SHIFTS

       Recurring weekly shifts: dayOfWeek 0 (Sun) … 6 (Sat),
       times stored as HH:MM text.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS staff_shifts (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "userId" text
          NOT NULL
          REFERENCES users(id)
          ON DELETE CASCADE,

        "dayOfWeek" integer NOT NULL,

        "startTime" text NOT NULL,

        "endTime" text NOT NULL,

        note text,

        "createdAt" text NOT NULL
      )
    `);

    await renameColumnIfNeeded(db, "staff_shifts", "tenantid", "tenantId");

    await renameColumnIfNeeded(db, "staff_shifts", "userid", "userId");

    await renameColumnIfNeeded(db, "staff_shifts", "dayofweek", "dayOfWeek");

    await renameColumnIfNeeded(db, "staff_shifts", "starttime", "startTime");

    await renameColumnIfNeeded(db, "staff_shifts", "endtime", "endTime");

    await renameColumnIfNeeded(db, "staff_shifts", "createdat", "createdAt");

    await addColumnIfMissing(
      db,
      "staff_shifts",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(
      db,
      "staff_shifts",
      "userId",
      `text NOT NULL REFERENCES users(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(
      db,
      "staff_shifts",
      "dayOfWeek",
      "integer NOT NULL",
    );

    await addColumnIfMissing(db, "staff_shifts", "startTime", "text NOT NULL");

    await addColumnIfMissing(db, "staff_shifts", "endTime", "text NOT NULL");

    await addColumnIfMissing(db, "staff_shifts", "note", "text");

    await addColumnIfMissing(db, "staff_shifts", "createdAt", "text");

    await db.query(`
      CREATE INDEX IF NOT EXISTS staff_shifts_tenant_idx
      ON staff_shifts("tenantId", "userId", "dayOfWeek")
    `);

    /* =====================================================
       STAFF ATTENDANCE

       One record per staff per date. status:
       present | absent | leave | half_day.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS staff_attendance (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "userId" text
          NOT NULL
          REFERENCES users(id)
          ON DELETE CASCADE,

        date text NOT NULL,

        status text NOT NULL DEFAULT 'present',

        "checkIn" text,

        "checkOut" text,

        note text,

        "createdAt" text NOT NULL
      )
    `);

    await renameColumnIfNeeded(db, "staff_attendance", "tenantid", "tenantId");

    await renameColumnIfNeeded(db, "staff_attendance", "userid", "userId");

    await renameColumnIfNeeded(db, "staff_attendance", "checkin", "checkIn");

    await renameColumnIfNeeded(db, "staff_attendance", "checkout", "checkOut");

    await renameColumnIfNeeded(
      db,
      "staff_attendance",
      "createdat",
      "createdAt",
    );

    await addColumnIfMissing(
      db,
      "staff_attendance",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(
      db,
      "staff_attendance",
      "userId",
      `text NOT NULL REFERENCES users(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(db, "staff_attendance", "date", "text NOT NULL");

    await addColumnIfMissing(
      db,
      "staff_attendance",
      "status",
      "text NOT NULL DEFAULT 'present'",
    );

    await addColumnIfMissing(db, "staff_attendance", "checkIn", "text");

    await addColumnIfMissing(db, "staff_attendance", "checkOut", "text");

    await addColumnIfMissing(db, "staff_attendance", "note", "text");

    await addColumnIfMissing(db, "staff_attendance", "createdAt", "text");

    await db.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS staff_attendance_user_date_unique
      ON staff_attendance("userId", date)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS staff_attendance_tenant_idx
      ON staff_attendance("tenantId", date DESC)
    `);

    await addColumnIfMissing(
      db,
      "orders",
      "pointsRedeemed",
      "integer NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "orders",
      "pointsEarned",
      "integer NOT NULL DEFAULT 0",
    );

    await db.query(`
      CREATE INDEX IF NOT EXISTS orders_tenant_customer_idx
      ON orders("tenantId", "customerId")
    `);

    /* Supports the orders list filters, which run server-side:
       status + recency, and the COALESCE("scheduledAt","createdAt")
       fulfillment date used by the date-range filter. Both date columns
       are `text` ISO-8601 UTC strings, so the expression index matches
       the >= / < string comparison the route performs. */

    await db.query(`
      CREATE INDEX IF NOT EXISTS orders_tenant_status_created_idx
      ON orders("tenantId", status, "createdAt" DESC)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS orders_tenant_fulfillment_idx
      ON orders("tenantId", (COALESCE("scheduledAt", "createdAt")) DESC)
    `);

    /* =====================================================
       MEMBERSHIP TIERS

       Loyalty tiers per tenant (e.g. Silver / Gold) driven by
       lifetime spend. Orderable via "orderIndex".
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS membership_tiers (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        name text NOT NULL,

        "minSpend" double precision NOT NULL DEFAULT 0,

        perks jsonb DEFAULT '[]'::jsonb,

        "orderIndex" integer NOT NULL DEFAULT 0,

        "createdAt" text NOT NULL
      )
    `);

    await renameColumnIfNeeded(db, "membership_tiers", "tenantid", "tenantId");

    await renameColumnIfNeeded(db, "membership_tiers", "minspend", "minSpend");

    await renameColumnIfNeeded(
      db,
      "membership_tiers",
      "orderindex",
      "orderIndex",
    );

    await renameColumnIfNeeded(
      db,
      "membership_tiers",
      "createdat",
      "createdAt",
    );

    await addColumnIfMissing(
      db,
      "membership_tiers",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(
      db,
      "membership_tiers",
      "minSpend",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "membership_tiers",
      "perks",
      `jsonb DEFAULT '[]'::jsonb`,
    );

    await addColumnIfMissing(
      db,
      "membership_tiers",
      "orderIndex",
      "integer NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(db, "membership_tiers", "createdAt", "text");

    await db.query(`
      CREATE INDEX IF NOT EXISTS membership_tiers_tenant_idx
      ON membership_tiers("tenantId", "minSpend")
    `);

    /* =====================================================
       WALLET TRANSACTIONS

       Append-only ledger behind customers.walletBalance.
       type: credit | debit. "balanceAfter" snapshots the balance.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS wallet_transactions (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "customerId" text
          NOT NULL
          REFERENCES customers(id)
          ON DELETE CASCADE,

        type text NOT NULL,

        amount double precision NOT NULL,

        reason text,

        "orderId" text,

        "balanceAfter" double precision NOT NULL DEFAULT 0,

        "createdBy" text,

        "createdAt" text NOT NULL
      )
    `);

    await renameColumnIfNeeded(
      db,
      "wallet_transactions",
      "tenantid",
      "tenantId",
    );

    await renameColumnIfNeeded(
      db,
      "wallet_transactions",
      "customerid",
      "customerId",
    );

    await renameColumnIfNeeded(db, "wallet_transactions", "orderid", "orderId");

    await renameColumnIfNeeded(
      db,
      "wallet_transactions",
      "balanceafter",
      "balanceAfter",
    );

    await renameColumnIfNeeded(
      db,
      "wallet_transactions",
      "createdby",
      "createdBy",
    );

    await renameColumnIfNeeded(
      db,
      "wallet_transactions",
      "createdat",
      "createdAt",
    );

    await addColumnIfMissing(
      db,
      "wallet_transactions",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(
      db,
      "wallet_transactions",
      "customerId",
      `text NOT NULL REFERENCES customers(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(
      db,
      "wallet_transactions",
      "type",
      "text NOT NULL",
    );

    await addColumnIfMissing(
      db,
      "wallet_transactions",
      "amount",
      "double precision NOT NULL",
    );

    await addColumnIfMissing(db, "wallet_transactions", "reason", "text");

    await addColumnIfMissing(db, "wallet_transactions", "orderId", "text");

    await addColumnIfMissing(
      db,
      "wallet_transactions",
      "balanceAfter",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(db, "wallet_transactions", "createdBy", "text");

    await addColumnIfMissing(db, "wallet_transactions", "createdAt", "text");

    await db.query(`
      CREATE INDEX IF NOT EXISTS wallet_transactions_customer_idx
      ON wallet_transactions("customerId", "createdAt" DESC)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS wallet_transactions_tenant_idx
      ON wallet_transactions("tenantId", "createdAt" DESC)
    `);

    /* =====================================================
       WALLET TOP-UP REQUESTS

       Customer asks for a top-up from the storefront; the business
       confirms after receiving cash/UPI, which credits the wallet.
       Mirrors the subscription payment-request pattern.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS wallet_topup_requests (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "customerId" text
          NOT NULL
          REFERENCES customers(id)
          ON DELETE CASCADE,

        amount double precision NOT NULL,

        note text,

        status text NOT NULL DEFAULT 'pending',

        "adminNote" text,

        "reviewedBy" text,

        "reviewedAt" text,

        "createdAt" text NOT NULL
      )
    `);

    await renameColumnIfNeeded(
      db,
      "wallet_topup_requests",
      "tenantid",
      "tenantId",
    );

    await renameColumnIfNeeded(
      db,
      "wallet_topup_requests",
      "customerid",
      "customerId",
    );

    await renameColumnIfNeeded(
      db,
      "wallet_topup_requests",
      "adminnote",
      "adminNote",
    );

    await renameColumnIfNeeded(
      db,
      "wallet_topup_requests",
      "reviewedby",
      "reviewedBy",
    );

    await renameColumnIfNeeded(
      db,
      "wallet_topup_requests",
      "reviewedat",
      "reviewedAt",
    );

    await renameColumnIfNeeded(
      db,
      "wallet_topup_requests",
      "createdat",
      "createdAt",
    );

    await addColumnIfMissing(
      db,
      "wallet_topup_requests",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(
      db,
      "wallet_topup_requests",
      "customerId",
      `text NOT NULL REFERENCES customers(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(
      db,
      "wallet_topup_requests",
      "amount",
      "double precision NOT NULL",
    );

    await addColumnIfMissing(db, "wallet_topup_requests", "note", "text");

    await addColumnIfMissing(
      db,
      "wallet_topup_requests",
      "status",
      "text NOT NULL DEFAULT 'pending'",
    );

    await addColumnIfMissing(db, "wallet_topup_requests", "adminNote", "text");

    await addColumnIfMissing(db, "wallet_topup_requests", "reviewedBy", "text");

    await addColumnIfMissing(db, "wallet_topup_requests", "reviewedAt", "text");

    await addColumnIfMissing(db, "wallet_topup_requests", "createdAt", "text");

    await db.query(`
      CREATE INDEX IF NOT EXISTS wallet_topup_requests_tenant_status_idx
      ON wallet_topup_requests("tenantId", status, "createdAt" DESC)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS wallet_topup_requests_customer_idx
      ON wallet_topup_requests("customerId", "createdAt" DESC)
    `);

    /* =====================================================
       INVOICES

       Created automatically when an order completes. Items and
       customer are snapshotted so later order edits never change
       what was billed. Number is per-tenant per-day:
       INV-181126-0001.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS invoices (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "orderId" text
          NOT NULL
          REFERENCES orders(id)
          ON DELETE CASCADE,

        "customerId" text,

        number text NOT NULL,

        status text NOT NULL DEFAULT 'issued',

        customer jsonb,

        items jsonb,

        subtotal double precision NOT NULL DEFAULT 0,

        "deliveryFee" double precision NOT NULL DEFAULT 0,

        discount double precision NOT NULL DEFAULT 0,

        "membershipDiscount" double precision NOT NULL DEFAULT 0,

        "manualDiscount" double precision NOT NULL DEFAULT 0,

        "taxRate" double precision NOT NULL DEFAULT 0,

        "taxAmount" double precision NOT NULL DEFAULT 0,

        payments jsonb NOT NULL DEFAULT '[]'::jsonb,

        total double precision NOT NULL DEFAULT 0,

        mode text,

        "issuedAt" text NOT NULL,

        "cancelledAt" text,

        "createdAt" text NOT NULL
      )
    `);

    await renameColumnIfNeeded(db, "invoices", "tenantid", "tenantId");

    await renameColumnIfNeeded(db, "invoices", "orderid", "orderId");

    await renameColumnIfNeeded(db, "invoices", "customerid", "customerId");

    await renameColumnIfNeeded(db, "invoices", "deliveryfee", "deliveryFee");

    await renameColumnIfNeeded(db, "invoices", "issuedat", "issuedAt");

    await renameColumnIfNeeded(db, "invoices", "cancelledat", "cancelledAt");

    await renameColumnIfNeeded(db, "invoices", "createdat", "createdAt");

    await addColumnIfMissing(
      db,
      "invoices",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(
      db,
      "invoices",
      "orderId",
      `text NOT NULL REFERENCES orders(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(db, "invoices", "customerId", "text");

    await addColumnIfMissing(db, "invoices", "number", "text NOT NULL");

    await addColumnIfMissing(
      db,
      "invoices",
      "status",
      "text NOT NULL DEFAULT 'issued'",
    );

    await addColumnIfMissing(db, "invoices", "customer", "jsonb");

    await addColumnIfMissing(db, "invoices", "items", "jsonb");

    await addColumnIfMissing(
      db,
      "invoices",
      "subtotal",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "invoices",
      "deliveryFee",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "invoices",
      "discount",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "invoices",
      "membershipDiscount",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "invoices",
      "manualDiscount",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "invoices",
      "taxRate",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "invoices",
      "taxAmount",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "invoices",
      "payments",
      "jsonb NOT NULL DEFAULT '[]'::jsonb",
    );

    await addColumnIfMissing(db, "invoices", "membershipApplied", "boolean");

    await addColumnIfMissing(
      db,
      "invoices",
      "total",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(db, "invoices", "mode", "text");

    await addColumnIfMissing(db, "invoices", "issuedAt", "text NOT NULL");

    await addColumnIfMissing(db, "invoices", "cancelledAt", "text");

    await addColumnIfMissing(db, "invoices", "createdAt", "text");

    /* One primary document per order (not credit notes); unique numbers. */
    await db.query(`
      ALTER TABLE invoices ADD COLUMN IF NOT EXISTS "docType" text NOT NULL DEFAULT 'receipt';
      DROP INDEX IF EXISTS invoices_order_unique;
      CREATE UNIQUE INDEX IF NOT EXISTS invoices_order_primary_unique ON invoices("orderId") WHERE "docType" <> 'credit_note' AND status <> 'cancelled'
    `);

    await db.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS invoices_tenant_number_unique
      ON invoices("tenantId", number)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS invoices_tenant_issued_idx
      ON invoices("tenantId", "issuedAt" DESC)
    `);

    /* =====================================================
       INVENTORY ITEMS

       Tracked stock per tenant. Optionally linked to a product so
       completing an order can auto-deduct the sold quantities.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS inventory_items (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "productId" text
          REFERENCES products(id)
          ON DELETE SET NULL,

        name text NOT NULL,

        sku text,

        unit text NOT NULL DEFAULT 'pcs',

        "stockQty" double precision NOT NULL DEFAULT 0,

        "lowStockThreshold" double precision NOT NULL DEFAULT 0,

        "expiryDate" text,

        "isActive" boolean NOT NULL DEFAULT true,

        "createdAt" text NOT NULL
      )
    `);

    await renameColumnIfNeeded(db, "inventory_items", "tenantid", "tenantId");

    await renameColumnIfNeeded(db, "inventory_items", "productid", "productId");

    await renameColumnIfNeeded(db, "inventory_items", "stockqty", "stockQty");

    await renameColumnIfNeeded(
      db,
      "inventory_items",
      "lowstockthreshold",
      "lowStockThreshold",
    );

    await renameColumnIfNeeded(
      db,
      "inventory_items",
      "expirydate",
      "expiryDate",
    );

    await renameColumnIfNeeded(db, "inventory_items", "isactive", "isActive");

    await renameColumnIfNeeded(db, "inventory_items", "createdat", "createdAt");

    await addColumnIfMissing(
      db,
      "inventory_items",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(
      db,
      "inventory_items",
      "productId",
      `text REFERENCES products(id) ON DELETE SET NULL`,
    );

    await addColumnIfMissing(db, "inventory_items", "name", "text NOT NULL");

    await addColumnIfMissing(db, "inventory_items", "sku", "text");

    await addColumnIfMissing(
      db,
      "inventory_items",
      "unit",
      "text NOT NULL DEFAULT 'pcs'",
    );

    await addColumnIfMissing(
      db,
      "inventory_items",
      "stockQty",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "inventory_items",
      "lowStockThreshold",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(db, "inventory_items", "expiryDate", "text");

    await addColumnIfMissing(
      db,
      "inventory_items",
      "isActive",
      "boolean NOT NULL DEFAULT true",
    );

    await addColumnIfMissing(db, "inventory_items", "createdAt", "text");

    await db.query(`
      CREATE INDEX IF NOT EXISTS inventory_tenant_idx
      ON inventory_items("tenantId", "isActive", name)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS inventory_product_idx
      ON inventory_items("tenantId", "productId")
    `);

    await addColumnIfMissing(
      db,
      "inventory_items",
      "outletId",
      `text REFERENCES outlets(id) ON DELETE SET NULL`,
    );

    /* =====================================================
       STOCK MOVEMENTS

       Append-only ledger. qty is signed: positive adds stock
       (purchase / restock adjustment), negative removes it
       (sale / waste / damage / expiry).
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS stock_movements (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "itemId" text
          NOT NULL
          REFERENCES inventory_items(id)
          ON DELETE CASCADE,

        type text NOT NULL,

        qty double precision NOT NULL,

        note text,

        "refOrderId" text,

        "createdBy" text,

        "createdAt" text NOT NULL
      )
    `);

    await renameColumnIfNeeded(db, "stock_movements", "tenantid", "tenantId");

    await renameColumnIfNeeded(db, "stock_movements", "itemid", "itemId");

    await renameColumnIfNeeded(
      db,
      "stock_movements",
      "reforderid",
      "refOrderId",
    );

    await renameColumnIfNeeded(db, "stock_movements", "createdby", "createdBy");

    await renameColumnIfNeeded(db, "stock_movements", "createdat", "createdAt");

    await addColumnIfMissing(
      db,
      "stock_movements",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(
      db,
      "stock_movements",
      "itemId",
      `text NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(db, "stock_movements", "type", "text NOT NULL");

    await addColumnIfMissing(
      db,
      "stock_movements",
      "qty",
      "double precision NOT NULL",
    );

    await addColumnIfMissing(db, "stock_movements", "note", "text");

    await addColumnIfMissing(db, "stock_movements", "refOrderId", "text");

    await addColumnIfMissing(db, "stock_movements", "createdBy", "text");

    await addColumnIfMissing(db, "stock_movements", "createdAt", "text");

    await db.query(`
      CREATE INDEX IF NOT EXISTS stock_movements_item_idx
      ON stock_movements("itemId", "createdAt" DESC)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS stock_movements_order_idx
      ON stock_movements("refOrderId")
    `);

    /* =====================================================
       MEMBERSHIP PLANS

       Paid memberships the business sells to its customers
       (e.g. "Gold - ₹999/year, 10% off all orders"). Customers join
       by paying from their wallet (or the owner records the payment).
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS membership_plans (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        name text NOT NULL,

        description text,

        price double precision NOT NULL DEFAULT 0,

        "durationDays" integer,

        "discountPercent" double precision NOT NULL DEFAULT 0,

        "isActive" boolean NOT NULL DEFAULT true,

        "orderIndex" integer NOT NULL DEFAULT 0,

        "createdAt" text NOT NULL
      )
    `);

    await renameColumnIfNeeded(db, "membership_plans", "tenantid", "tenantId");
    await renameColumnIfNeeded(
      db,
      "membership_plans",
      "durationdays",
      "durationDays",
    );
    await renameColumnIfNeeded(
      db,
      "membership_plans",
      "discountpercent",
      "discountPercent",
    );
    await renameColumnIfNeeded(db, "membership_plans", "isactive", "isActive");
    await renameColumnIfNeeded(
      db,
      "membership_plans",
      "orderindex",
      "orderIndex",
    );
    await renameColumnIfNeeded(
      db,
      "membership_plans",
      "createdat",
      "createdAt",
    );

    await addColumnIfMissing(
      db,
      "membership_plans",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );
    await addColumnIfMissing(db, "membership_plans", "name", "text NOT NULL");
    await addColumnIfMissing(db, "membership_plans", "description", "text");
    await addColumnIfMissing(
      db,
      "membership_plans",
      "price",
      "double precision NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(db, "membership_plans", "durationDays", "integer");
    await addColumnIfMissing(
      db,
      "membership_plans",
      "discountPercent",
      "double precision NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(
      db,
      "membership_plans",
      "isActive",
      "boolean NOT NULL DEFAULT true",
    );
    await addColumnIfMissing(
      db,
      "membership_plans",
      "orderIndex",
      "integer NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(db, "membership_plans", "createdAt", "text");

    /*
     * Plan benefits & limits.
     *
     *   maxUsesPerMembership - how many times a member can redeem the
     *     plan's discount (NULL/0 = unlimited).
     *   maxUsesPerItem - same, but per applicable product/category
     *     (NULL/0 = unlimited).
     *   walletCredit - one-time wallet top-up granted when a customer
     *     joins the plan.
     *   benefits - jsonb array of strings shown on the storefront
     *     ("Free haircut every month", ...).
     *   applicableProductIds / applicableCategoryIds - jsonb arrays.
     *     NULL or empty = the discount applies to everything; otherwise
     *     only the listed products / products in the listed categories
     *     are discounted.
     */
    await addColumnIfMissing(
      db,
      "membership_plans",
      "maxUsesPerMembership",
      "integer",
    );
    await addColumnIfMissing(
      db,
      "membership_plans",
      "maxUsesPerItem",
      "integer",
    );
    await addColumnIfMissing(
      db,
      "membership_plans",
      "walletCredit",
      "double precision NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(
      db,
      "membership_plans",
      "benefits",
      `jsonb DEFAULT '[]'::jsonb`,
    );
    await addColumnIfMissing(
      db,
      "membership_plans",
      "applicableProductIds",
      `jsonb DEFAULT '[]'::jsonb`,
    );
    await addColumnIfMissing(
      db,
      "membership_plans",
      "applicableCategoryIds",
      `jsonb DEFAULT '[]'::jsonb`,
    );

    /*
     * Orders can remember which membership plan priced their discount.
     * Added here (after membership_plans exists) so the FK is valid.
     */
    await addColumnIfMissing(
      db,
      "orders",
      "membershipPlanId",
      `text REFERENCES membership_plans(id) ON DELETE SET NULL`,
    );

    /* =====================================================
       MEMBERSHIP GROUPS

       Named bundles of customers under one plan (e.g. "Corporate",
       "Family") - useful for bulk enrollment and reporting.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS membership_groups (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        name text NOT NULL,

        description text,

        "planId" text
          REFERENCES membership_plans(id)
          ON DELETE SET NULL,

        "isShared" boolean NOT NULL DEFAULT false,

        "createdAt" text NOT NULL
      )
    `);

    await renameColumnIfNeeded(db, "membership_groups", "tenantid", "tenantId");
    await renameColumnIfNeeded(db, "membership_groups", "planid", "planId");
    await renameColumnIfNeeded(db, "membership_groups", "createdat", "createdAt");

    await addColumnIfMissing(
      db,
      "membership_groups",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );
    await addColumnIfMissing(db, "membership_groups", "name", "text NOT NULL");
    await addColumnIfMissing(db, "membership_groups", "description", "text");
    await addColumnIfMissing(
      db,
      "membership_groups",
      "planId",
      `text REFERENCES membership_plans(id) ON DELETE SET NULL`,
    );
    await addColumnIfMissing(
      db,
      "membership_groups",
      "isShared",
      "boolean NOT NULL DEFAULT false",
    );
    await addColumnIfMissing(db, "membership_groups", "createdAt", "text");
    await ensureGroupNameIndex(db);

    /* =====================================================
       CUSTOMER MEMBERSHIPS

       One row per customer enrollment (renewals append new rows so
       history is preserved).
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS customer_memberships (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "customerId" text
          NOT NULL
          REFERENCES customers(id)
          ON DELETE CASCADE,

        "planId" text
          NOT NULL
          REFERENCES membership_plans(id)
          ON DELETE CASCADE,

        "groupId" text
          REFERENCES membership_groups(id)
          ON DELETE SET NULL,

        "sharedRunId" text,

        status text NOT NULL DEFAULT 'active',

        "pricePaid" double precision NOT NULL DEFAULT 0,

        "paymentType" text NOT NULL DEFAULT 'manual',

        "startedAt" text NOT NULL,

        "expiresAt" text,

        "createdBy" text,

        "createdAt" text NOT NULL
      )
    `);

    await renameColumnIfNeeded(db, "customer_memberships", "tenantid", "tenantId");
    await renameColumnIfNeeded(db, "customer_memberships", "customerid", "customerId");
    await renameColumnIfNeeded(db, "customer_memberships", "planid", "planId");
    await renameColumnIfNeeded(
      db,
      "customer_memberships",
      "groupid",
      "groupId",
    );
    await renameColumnIfNeeded(
      db,
      "customer_memberships",
      "pricepaid",
      "pricePaid",
    );
    await renameColumnIfNeeded(
      db,
      "customer_memberships",
      "paymenttype",
      "paymentType",
    );
    await renameColumnIfNeeded(
      db,
      "customer_memberships",
      "startedat",
      "startedAt",
    );
    await renameColumnIfNeeded(
      db,
      "customer_memberships",
      "expiresat",
      "expiresAt",
    );
    await renameColumnIfNeeded(
      db,
      "customer_memberships",
      "createdby",
      "createdBy",
    );
    await renameColumnIfNeeded(
      db,
      "customer_memberships",
      "createdat",
      "createdAt",
    );

    await addColumnIfMissing(
      db,
      "customer_memberships",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );
    await addColumnIfMissing(
      db,
      "customer_memberships",
      "customerId",
      `text NOT NULL REFERENCES customers(id) ON DELETE CASCADE`,
    );
    await addColumnIfMissing(
      db,
      "customer_memberships",
      "planId",
      `text NOT NULL REFERENCES membership_plans(id) ON DELETE CASCADE`,
    );
    await addColumnIfMissing(
      db,
      "customer_memberships",
      "groupId",
      `text REFERENCES membership_groups(id) ON DELETE SET NULL`,
    );
    await addColumnIfMissing(db, "customer_memberships", "sharedRunId", "text");
    await addColumnIfMissing(
      db,
      "customer_memberships",
      "idempotencyKey",
      "text",
    );
    await db.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS customer_memberships_idempotency_key_idx
      ON customer_memberships("tenantId", "idempotencyKey")
      WHERE "idempotencyKey" IS NOT NULL
    `);
    await addColumnIfMissing(
      db,
      "customer_memberships",
      "status",
      "text NOT NULL DEFAULT 'active'",
    );
    await addColumnIfMissing(
      db,
      "customer_memberships",
      "pricePaid",
      "double precision NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(
      db,
      "customer_memberships",
      "paymentType",
      "text NOT NULL DEFAULT 'manual'",
    );
    await addColumnIfMissing(
      db,
      "customer_memberships",
      "startedAt",
      "text NOT NULL",
    );
    await addColumnIfMissing(db, "customer_memberships", "expiresAt", "text");
    await addColumnIfMissing(db, "customer_memberships", "createdBy", "text");
    await addColumnIfMissing(db, "customer_memberships", "createdAt", "text");

    /*
     * Per-membership rollups, maintained by the usage engine so the
     * dashboard can show "which services/products this customer used,
     * how many times, and how much they spent" without aggregating
     * the usage ledger on every read.
     *
     *   pricePaid - what the member funded. This is the membership's
     *     ring-fenced spendable allowance, released only by this run.
     *   discountReceived - credit DRAWN so far. remaining =
     *     pricePaid − discountReceived is the unspent allowance. This
     *     used to accumulate the plan discount; it now accumulates what
     *     the credit actually paid, which is why the discount keeps its
     *     own counter below.
     *   discountSaved - total ₹ discounted across this run, i.e. the
     *     benefit the member actually received. Kept separate so
     *     "saved ₹X" reporting stays truthful.
     *   walletUsed - wallet spent while this run was active (renewals
     *     and payments attributed to a run come through the engine).
     *   amountPaid - pricePaid + any renewals recorded against the run.
     *   totalSpend - orders/booking totals placed during this run.
     *   usesCount / itemUses - jsonb map of applicable item id → count
     *     for per-item limits.
     */
    await addColumnIfMissing(
      db,
      "customer_memberships",
      "usesCount",
      "integer NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(
      db,
      "customer_memberships",
      "discountReceived",
      "double precision NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(
      db,
      "customer_memberships",
      "discountSaved",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "customer_memberships",
      "walletUsed",
      "double precision NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(
      db,
      "customer_memberships",
      "amountPaid",
      "double precision NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(
      db,
      "customer_memberships",
      "totalSpend",
      "double precision NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(
      db,
      "customer_memberships",
      "itemUses",
      `jsonb DEFAULT '{}'::jsonb`,
    );

    /*
     * Orders also remember the exact membership run (customer_memberships
     * row) that funded the discount - a customer can have several
     * memberships over time, so per-membership usage must link here.
     * Placed after the customer_memberships table exists so the FK
     * reference resolves on a fresh database.
     */
    await addColumnIfMissing(
      db,
      "orders",
      "membershipId",
      `text REFERENCES customer_memberships(id) ON DELETE SET NULL`,
    );
    await ensureWalletMembershipLink(db);

    /* =====================================================
       MEMBERSHIP USAGE LEDGER

       One row per redeemed benefit: every time a member's plan discount
       applies to an order or booking, an entry records WHICH item(s)
       (product/service), HOW MANY times, the discount value and wallet
       amount used. This is the per-customer-per-membership trail the
       business reports on - Customer 1 and Customer 2 on the same plan
       never share rows.

       type: 'order' | 'booking'
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS membership_usages (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "membershipId" text
          NOT NULL
          REFERENCES customer_memberships(id)
          ON DELETE CASCADE,

        "customerId" text
          NOT NULL
          REFERENCES customers(id)
          ON DELETE CASCADE,

        "planId" text
          NOT NULL
          REFERENCES membership_plans(id)
          ON DELETE CASCADE,

        "orderId" text,

        type text NOT NULL DEFAULT 'order',

        "itemsUsed" jsonb DEFAULT '[]'::jsonb,

        "discountAmount" double precision NOT NULL DEFAULT 0,

        "balanceDraw" double precision NOT NULL DEFAULT 0,

        "walletUsed" double precision NOT NULL DEFAULT 0,

        "amountPaid" double precision NOT NULL DEFAULT 0,

        "totalAmount" double precision NOT NULL DEFAULT 0,

        "createdAt" text NOT NULL
      )
    `);

    await renameColumnIfNeeded(db, "membership_usages", "tenantid", "tenantId");
    await renameColumnIfNeeded(
      db,
      "membership_usages",
      "membershipid",
      "membershipId",
    );
    await renameColumnIfNeeded(
      db,
      "membership_usages",
      "customerid",
      "customerId",
    );
    await renameColumnIfNeeded(db, "membership_usages", "planid", "planId");
    await renameColumnIfNeeded(db, "membership_usages", "orderid", "orderId");
    await renameColumnIfNeeded(
      db,
      "membership_usages",
      "itemsused",
      "itemsUsed",
    );
    await renameColumnIfNeeded(
      db,
      "membership_usages",
      "discountamount",
      "discountAmount",
    );
    await renameColumnIfNeeded(
      db,
      "membership_usages",
      "balancedraw",
      "balanceDraw",
    );
    await renameColumnIfNeeded(
      db,
      "membership_usages",
      "walletused",
      "walletUsed",
    );
    await renameColumnIfNeeded(
      db,
      "membership_usages",
      "amountpaid",
      "amountPaid",
    );
    await renameColumnIfNeeded(
      db,
      "membership_usages",
      "totalamount",
      "totalAmount",
    );
    await renameColumnIfNeeded(
      db,
      "membership_usages",
      "createdat",
      "createdAt",
    );

    await addColumnIfMissing(
      db,
      "membership_usages",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );
    await addColumnIfMissing(
      db,
      "membership_usages",
      "membershipId",
      `text NOT NULL REFERENCES customer_memberships(id) ON DELETE CASCADE`,
    );
    await addColumnIfMissing(
      db,
      "membership_usages",
      "customerId",
      `text NOT NULL REFERENCES customers(id) ON DELETE CASCADE`,
    );
    await addColumnIfMissing(
      db,
      "membership_usages",
      "planId",
      `text NOT NULL REFERENCES membership_plans(id) ON DELETE CASCADE`,
    );
    await addColumnIfMissing(db, "membership_usages", "orderId", "text");
    await addColumnIfMissing(
      db,
      "membership_usages",
      "type",
      "text NOT NULL DEFAULT 'order'",
    );
    await addColumnIfMissing(
      db,
      "membership_usages",
      "itemsUsed",
      `jsonb DEFAULT '[]'::jsonb`,
    );
    await addColumnIfMissing(
      db,
      "membership_usages",
      "discountAmount",
      "double precision NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(
      db,
      "membership_usages",
      "balanceDraw",
      "double precision NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(
      db,
      "membership_usages",
      "walletUsed",
      "double precision NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(
      db,
      "membership_usages",
      "amountPaid",
      "double precision NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(
      db,
      "membership_usages",
      "totalAmount",
      "double precision NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(db, "membership_usages", "createdAt", "text");

    await db.query(`
      CREATE INDEX IF NOT EXISTS membership_usages_membership_idx
      ON membership_usages("membershipId", "createdAt" DESC)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS membership_usages_customer_idx
      ON membership_usages("tenantId", "customerId", "createdAt" DESC)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS membership_usages_order_idx
      ON membership_usages("orderId")
    `);

    /* =====================================================
       MEMBERSHIP GROUP MEMBERS

       Explicit customer ↔ group links (a group can exist without
       enrollments, and one customer can belong to several groups).
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS membership_group_members (
        "groupId" text
          NOT NULL
          REFERENCES membership_groups(id)
          ON DELETE CASCADE,

        "customerId" text
          NOT NULL
          REFERENCES customers(id)
          ON DELETE CASCADE,

        "createdAt" text NOT NULL,

        PRIMARY KEY ("groupId", "customerId")
      )
    `);

    await renameColumnIfNeeded(
      db,
      "membership_group_members",
      "groupid",
      "groupId",
    );
    await renameColumnIfNeeded(
      db,
      "membership_group_members",
      "customerid",
      "customerId",
    );
    await renameColumnIfNeeded(
      db,
      "membership_group_members",
      "createdat",
      "createdAt",
    );

    await addColumnIfMissing(
      db,
      "membership_group_members",
      "groupId",
      `text NOT NULL REFERENCES membership_groups(id) ON DELETE CASCADE`,
    );
    await addColumnIfMissing(
      db,
      "membership_group_members",
      "customerId",
      `text NOT NULL REFERENCES customers(id) ON DELETE CASCADE`,
    );
    await addColumnIfMissing(
      db,
      "membership_group_members",
      "createdAt",
      "text",
    );

    await db.query(`
      CREATE INDEX IF NOT EXISTS customer_memberships_customer_idx
      ON customer_memberships("tenantId", "customerId", status)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS customer_memberships_shared_run_idx
      ON customer_memberships("tenantId", "sharedRunId")
      WHERE "sharedRunId" IS NOT NULL
    `);

    /* =====================================================
       COUPON REWARDS

       A customer shares their code; when a brand-new customer signs
       up with it, a `customer_coupons` row is created as 'pending'.
       When that redeemer customer later completes a paid, qualifying
       order or booking, both sides are credited into their customer
       wallets.

       reward amounts are snapshotted onto the row at bind time so a
       tenant changing the program later cannot retroactively rewrite
       what an existing coupon earned.

       The two `*CreditedAt` columns are the idempotency lock. Each
       side is claimed with its own conditional
       `UPDATE ... WHERE "<side>CreditedAt" IS NULL RETURNING id`; no
       row back means that side was already paid. Two columns rather
       than one status because it lets a half-finished payout (one
       wallet write threw) retry the missing side without risking a
       double credit on the side that succeeded.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS coupon_programs (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "isActive" boolean NOT NULL DEFAULT true,

        /* Wallet credit for the existing customer who made the coupon. */
        "sharerRewardAmount" double precision NOT NULL DEFAULT 0,

        /* Wallet credit for the new customer who redeemed the code. */
        "redeemerRewardAmount" double precision NOT NULL DEFAULT 0,

        /* Qualifying order/booking must reach this total to pay out. */
        "minOrderValue" double precision NOT NULL DEFAULT 0,

        /* Days from signup in which the coupon must qualify. */
        "attributionWindowDays" integer NOT NULL DEFAULT 30,

        /* Which order kinds trigger a payout. */
        "qualifiesOn" text NOT NULL DEFAULT 'both',

        /* Only pay out once the qualifying order/booking is actually paid. */
        "requirePaid" boolean NOT NULL DEFAULT true,

        "createdAt" text NOT NULL,

        "updatedAt" text
      )
    `);

    await db.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS coupon_programs_tenant_unique
      ON coupon_programs("tenantId")
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS customer_coupons (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "sharerCustomerId" text
          REFERENCES customers(id)
          ON DELETE CASCADE,

        "redeemerCustomerId" text
          NOT NULL
          REFERENCES customers(id)
          ON DELETE CASCADE,

        /* The code as it was applied, kept for audit after the fact. */
        code text,

        /* pending -> qualified -> credited, or expired / rejected. */
        status text NOT NULL DEFAULT 'pending',

        /* Snapshot of the program at bind time. Never re-read at payout. */
        "sharerRewardAmount" double precision NOT NULL DEFAULT 0,

        "redeemerRewardAmount" double precision NOT NULL DEFAULT 0,

        /* The order/booking that made this coupon qualify. */
        "qualifyingOrderId" text,

        "qualifyingOrderType" text,

        "qualifyingOrderTotal" double precision,

        "redeemedAt" text NOT NULL,

        /* Frozen from the program's attributionWindowDays at bind time. */
        "expiresAt" text,

        "qualifiedAt" text,

        "sharerCreditedAt" text,

        "redeemerCreditedAt" text,

        "rejectReason" text,

        "createdAt" text NOT NULL,

        "updatedAt" text,

        CONSTRAINT customer_coupons_status_check
          CHECK (status IN ('pending', 'qualified', 'credited', 'expired', 'rejected'))
      )
    `);

    /* One coupon per redeemer customer, for the life of the tenant. */
    await db.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS customer_coupons_redeemer_unique
      ON customer_coupons("tenantId", "redeemerCustomerId")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS customer_coupons_sharer_idx
      ON customer_coupons("tenantId", "sharerCustomerId")
    `);

    /* Drives the dashboard status filter and the expiry sweep. */
    await db.query(`
      CREATE INDEX IF NOT EXISTS customer_coupons_status_idx
      ON customer_coupons("tenantId", status)
    `);

    await addColumnIfMissing(
      db,
      "customer_coupons",
      "sharerCustomerId",
      `text REFERENCES customers(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(
      db,
      "customer_coupons",
      "redeemerCustomerId",
      `text NOT NULL REFERENCES customers(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(db, "customer_coupons", "code", "text");

    await addColumnIfMissing(
      db,
      "customer_coupons",
      "status",
      `text NOT NULL DEFAULT 'pending'`,
    );

    await addColumnIfMissing(
      db,
      "customer_coupons",
      "sharerRewardAmount",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "customer_coupons",
      "redeemerRewardAmount",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(
      db,
      "customer_coupons",
      "qualifyingOrderId",
      "text",
    );

    await addColumnIfMissing(
      db,
      "customer_coupons",
      "qualifyingOrderType",
      "text",
    );

    await addColumnIfMissing(
      db,
      "customer_coupons",
      "qualifyingOrderTotal",
      "double precision",
    );

    await addColumnIfMissing(db, "customer_coupons", "redeemedAt", "text");

    await addColumnIfMissing(db, "customer_coupons", "expiresAt", "text");

    await addColumnIfMissing(db, "customer_coupons", "qualifiedAt", "text");

    await addColumnIfMissing(
      db,
      "customer_coupons",
      "sharerCreditedAt",
      "text",
    );

    await addColumnIfMissing(
      db,
      "customer_coupons",
      "redeemerCreditedAt",
      "text",
    );

    /*
     * Stamped when the immediate wallet credit given to the redeemer customer
     * at bind time is reversed, and never cleared afterwards - it is what
     * makes the clawback idempotent. The reversal also clears
     * `redeemerCreditedAt`, so the row describes the bonus's current state
     * rather than its history and a later qualification can restore it
     * through the same credit path as a fresh bind. The wallet ledger is
     * where the history lives: credit, reversal and restoration are three
     * separate rows.
     */
    await addColumnIfMissing(
      db,
      "customer_coupons",
      "redeemerClawbackedAt",
      "text",
    );

    /*
     * How the coupon came in, so the business list can distinguish a code a
     * customer entered from one a staff member entered on their behalf.
     * "customer" | "staff". Null on rows created before this existed.
     */
    await addColumnIfMissing(db, "customer_coupons", "boundBy", "text");

    /* The staff user who entered the code, when boundBy = 'staff'. */
    await addColumnIfMissing(db, "customer_coupons", "boundByUserId", "text");

    /*
     * How much of the redeemer customer's bonus has been spent on orders and
     * bookings, cumulatively.
     *
     * `redeemerCreditedAt` alone cannot answer "is the bonus still in the
     * wallet", because spending it is an ordinary wallet debit - it does not
     * touch the coupon row. Without this, a fully spent bonus would keep
     * being offered on the next order, where the balance clamp would quietly
     * take the customer's own topped-up cash instead and call it the bonus.
     *
     * Available = reward − applied, and only while `redeemerCreditedAt` is
     * set. The clawback clears both together, so a restored bonus starts at
     * zero again rather than reading as already spent.
     */
    await addColumnIfMissing(
      db,
      "customer_coupons",
      "redeemerApplied",
      "double precision NOT NULL DEFAULT 0",
    );

    await addColumnIfMissing(db, "customer_coupons", "rejectReason", "text");

    await addColumnIfMissing(db, "customer_coupons", "updatedAt", "text");

    /* =====================================================
       FEATURE CATALOG

       The Features marketplace catalog, now in the database so
       platform admins own pricing and availability. lib/business/modules.js
       keeps the FEATURES constant as the seed source and as a
       label fallback for gating code.

       status:
         available - in the marketplace, tenants may buy it
         hidden    - not purchasable, existing activations keep working
         disabled  - global kill switch, off for every tenant
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS features (
        key text PRIMARY KEY,

        label text NOT NULL,

        description text,

        icon text,

        "yearlyPrice" double precision NOT NULL DEFAULT 0,

        status text NOT NULL DEFAULT 'available',

        "isBase" boolean NOT NULL DEFAULT false,

        "sortOrder" integer NOT NULL DEFAULT 0,

        "productLimit" integer,

        "categoryLimit" integer,

        "imageLimit" integer,

        "updatedAt" text
      )
    `);

    await addColumnIfMissing(db, "features", "label", "text NOT NULL");
    await addColumnIfMissing(db, "features", "description", "text");
    await addColumnIfMissing(db, "features", "icon", "text");
    await addColumnIfMissing(
      db,
      "features",
      "yearlyPrice",
      "double precision NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(
      db,
      "features",
      "status",
      "text NOT NULL DEFAULT 'available'",
    );
    await addColumnIfMissing(
      db,
      "features",
      "isBase",
      "boolean NOT NULL DEFAULT false",
    );
    await addColumnIfMissing(
      db,
      "features",
      "sortOrder",
      "integer NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(db, "features", "productLimit", "integer");
    await addColumnIfMissing(db, "features", "categoryLimit", "integer");
    await addColumnIfMissing(db, "features", "imageLimit", "integer");
    await addColumnIfMissing(db, "features", "updatedAt", "text");

    await db.query(`
      CREATE INDEX IF NOT EXISTS features_status_idx
      ON features(status, "sortOrder")
    `);

    /* Must run before seedFeatureCatalog() prunes the retired key. */
    await migrateResourcesFeatureIntoBookings(db);

    await seedFeatureCatalog(db);

    /* =====================================================
       PLATFORM AUDIT LOG

       Every privileged platform mutation lands here: price changes,
       tenant suspensions, feature grants. Never blocks a write -
       see lib/platform/platform-audit.js.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS platform_audit_log (
        id text PRIMARY KEY,

        "actorId" text,

        "actorName" text,

        action text NOT NULL,

        "targetType" text,

        "targetId" text,

        "targetLabel" text,

        detail jsonb,

        "createdAt" text NOT NULL
      )
    `);

    await addColumnIfMissing(db, "platform_audit_log", "actorId", "text");
    await addColumnIfMissing(db, "platform_audit_log", "actorName", "text");
    await addColumnIfMissing(
      db,
      "platform_audit_log",
      "action",
      "text NOT NULL",
    );
    await addColumnIfMissing(db, "platform_audit_log", "targetType", "text");
    await addColumnIfMissing(db, "platform_audit_log", "targetId", "text");
    await addColumnIfMissing(db, "platform_audit_log", "targetLabel", "text");
    await addColumnIfMissing(db, "platform_audit_log", "detail", "jsonb");
    await addColumnIfMissing(
      db,
      "platform_audit_log",
      "createdAt",
      "text NOT NULL",
    );

    await db.query(`
      CREATE INDEX IF NOT EXISTS platform_audit_log_created_idx
      ON platform_audit_log("createdAt" DESC)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS platform_audit_log_action_idx
      ON platform_audit_log(action, "createdAt" DESC)
    `);

    /* =====================================================
       PLATFORM TRAFFIC EVENTS

       Anonymous public traffic across the platform: storefront
       page views, storefront customer login attempts and tenant
       signup attempts. Fire-and-forget writes from lightweight
       client beacons and the public API routes - never blocks a
       request (see lib/platform/platform-analytics.js).

       `visitorId` is an anonymized per-browser UUID the first
       visit generates and keeps in localStorage, so unique-
       visitor counts are an approximation per device, never an
       account identity. `tenantSlug` is null on the platform's
       own marketing pages. Signup events may carry the owner's
       self-typed name and phone so an abandoned signup can be
       identified and followed up; other events stay anonymous.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS platform_traffic_events (
        id text PRIMARY KEY,

        "visitorId" text,

        "tenantSlug" text,

        "tenantId" text,

        "eventType" text NOT NULL,

        "pagePath" text,

        "pageTitle" text,

        sharer text,

        source text,

        "utmSource" text,

        "utmMedium" text,

        "utmCampaign" text,

        "searchQuery" text,

        "userAgent" text,

        "deviceType" text,

        "clientIp" text,

        timezone text,

        country text,

        city text,

        region text,

        "ownerName" text,

        "ownerPhone" text,

        "createdAt" text NOT NULL
      )
    `);

    await addColumnIfMissing(
      db,
      "platform_traffic_events",
      "visitorId",
      "text",
    );
    await addColumnIfMissing(
      db,
      "platform_traffic_events",
      "tenantSlug",
      "text",
    );
    await addColumnIfMissing(db, "platform_traffic_events", "tenantId", "text");
    await addColumnIfMissing(
      db,
      "platform_traffic_events",
      "eventType",
      "text NOT NULL",
    );
    await addColumnIfMissing(db, "platform_traffic_events", "pagePath", "text");
    await addColumnIfMissing(
      db,
      "platform_traffic_events",
      "pageTitle",
      "text",
    );
    await addColumnIfMissing(db, "platform_traffic_events", "sharer", "text");
    await addColumnIfMissing(db, "platform_traffic_events", "source", "text");
    await addColumnIfMissing(
      db,
      "platform_traffic_events",
      "utmSource",
      "text",
    );
    await addColumnIfMissing(
      db,
      "platform_traffic_events",
      "utmMedium",
      "text",
    );
    await addColumnIfMissing(
      db,
      "platform_traffic_events",
      "utmCampaign",
      "text",
    );
    await addColumnIfMissing(
      db,
      "platform_traffic_events",
      "searchQuery",
      "text",
    );
    await addColumnIfMissing(
      db,
      "platform_traffic_events",
      "userAgent",
      "text",
    );
    await addColumnIfMissing(
      db,
      "platform_traffic_events",
      "deviceType",
      "text",
    );
    await addColumnIfMissing(db, "platform_traffic_events", "clientIp", "text");
    await addColumnIfMissing(db, "platform_traffic_events", "timezone", "text");
    await addColumnIfMissing(db, "platform_traffic_events", "country", "text");
    await addColumnIfMissing(db, "platform_traffic_events", "city", "text");
    await addColumnIfMissing(db, "platform_traffic_events", "region", "text");
    await addColumnIfMissing(
      db,
      "platform_traffic_events",
      "ownerName",
      "text",
    );
    await addColumnIfMissing(
      db,
      "platform_traffic_events",
      "ownerPhone",
      "text",
    );
    await addColumnIfMissing(
      db,
      "platform_traffic_events",
      "createdAt",
      "text NOT NULL",
    );

    await db.query(`
      CREATE INDEX IF NOT EXISTS platform_traffic_events_created_idx
      ON platform_traffic_events("createdAt" DESC)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS platform_traffic_events_tenant_idx
      ON platform_traffic_events("tenantSlug", "createdAt" DESC)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS platform_traffic_events_type_idx
      ON platform_traffic_events("eventType", "createdAt" DESC)
    `);

    /* =====================================================
       TENANT ACTIVITY EVENTS

       What a tenant's team actually does in the business
       dashboard: sign-ins, page views and feature-interest
       actions (opening the plan chooser, managing a feature,
       submitting a payment, requesting a feature). Best-effort,
       fire-and-forget writes from the business API routes and
       the dashboard tracker - see lib/platform/platform-analytics.js.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS tenant_activity_events (
        id text PRIMARY KEY,

        "tenantId" text REFERENCES tenants(id) ON DELETE CASCADE,

        "actorId" text,

        "actorName" text,

        "eventType" text NOT NULL,

        "pagePath" text,

        detail jsonb,

        "createdAt" text NOT NULL
      )
    `);

    await addColumnIfMissing(
      db,
      "tenant_activity_events",
      "tenantId",
      "text REFERENCES tenants(id) ON DELETE CASCADE",
    );
    await addColumnIfMissing(db, "tenant_activity_events", "actorId", "text");
    await addColumnIfMissing(db, "tenant_activity_events", "actorName", "text");
    await addColumnIfMissing(
      db,
      "tenant_activity_events",
      "eventType",
      "text NOT NULL",
    );
    await addColumnIfMissing(db, "tenant_activity_events", "pagePath", "text");
    await addColumnIfMissing(db, "tenant_activity_events", "detail", "jsonb");
    await addColumnIfMissing(
      db,
      "tenant_activity_events",
      "createdAt",
      "text NOT NULL",
    );

    await db.query(`
      CREATE INDEX IF NOT EXISTS tenant_activity_events_tenant_idx
      ON tenant_activity_events("tenantId", "createdAt" DESC)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS tenant_activity_events_created_idx
      ON tenant_activity_events("createdAt" DESC)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS tenant_activity_events_type_idx
      ON tenant_activity_events("eventType", "createdAt" DESC)
    `);

    /* =====================================================
       PLATFORM FOLLOW-UP NOTES
       Admin discussion log per tenant (who called, what was discussed).
    ===================================================== */
    await db.query(`
      CREATE TABLE IF NOT EXISTS platform_followups (
        id text PRIMARY KEY,
        "tenantId" text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        note text NOT NULL,
        status text NOT NULL DEFAULT 'open',
        "nextFollowUpAt" text,
        "createdBy" text,
        "createdByName" text,
        "createdAt" text NOT NULL,
        "updatedAt" text
      )
    `);
    await addColumnIfMissing(db, "platform_followups", "status", "text NOT NULL DEFAULT 'open'");
    await addColumnIfMissing(db, "platform_followups", "nextFollowUpAt", "text");
    await addColumnIfMissing(db, "platform_followups", "createdBy", "text");
    await addColumnIfMissing(db, "platform_followups", "createdByName", "text");
    await addColumnIfMissing(db, "platform_followups", "updatedAt", "text");
    await db.query(`CREATE INDEX IF NOT EXISTS platform_followups_tenant_idx ON platform_followups("tenantId", "createdAt" DESC)`);

    /* =====================================================
       FEATURE ACTIVATIONS

       The Features marketplace is the single source of truth for
       what a tenant can use: one row per (tenant, feature) with its
       own billing cycle - status, start/expiry and payment details.
       Rows are never deleted: an expired feature drops out of the
       sidebar but keeps its history for renewal.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS feature_activations (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "featureKey" text NOT NULL,

        status text NOT NULL DEFAULT 'active',

        "startedAt" text NOT NULL,

        "expiresAt" text,

        amount double precision NOT NULL DEFAULT 0,

        "paymentType" text,

        "paymentRef" text,

        "activatedBy" text,

        "createdAt" text NOT NULL,

        "updatedAt" text
      )
    `);

    await renameColumnIfNeeded(
      db,
      "feature_activations",
      "tenantid",
      "tenantId",
    );
    await renameColumnIfNeeded(
      db,
      "feature_activations",
      "featurekey",
      "featureKey",
    );
    await renameColumnIfNeeded(
      db,
      "feature_activations",
      "startedat",
      "startedAt",
    );
    await renameColumnIfNeeded(
      db,
      "feature_activations",
      "expiresat",
      "expiresAt",
    );
    await renameColumnIfNeeded(
      db,
      "feature_activations",
      "paymenttype",
      "paymentType",
    );
    await renameColumnIfNeeded(
      db,
      "feature_activations",
      "paymentref",
      "paymentRef",
    );
    await renameColumnIfNeeded(
      db,
      "feature_activations",
      "activatedby",
      "activatedBy",
    );
    await renameColumnIfNeeded(
      db,
      "feature_activations",
      "createdat",
      "createdAt",
    );
    await renameColumnIfNeeded(
      db,
      "feature_activations",
      "updatedat",
      "updatedAt",
    );

    await addColumnIfMissing(
      db,
      "feature_activations",
      "tenantId",
      `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`,
    );
    await addColumnIfMissing(
      db,
      "feature_activations",
      "featureKey",
      "text NOT NULL",
    );
    await addColumnIfMissing(
      db,
      "feature_activations",
      "status",
      "text NOT NULL DEFAULT 'active'",
    );
    await addColumnIfMissing(
      db,
      "feature_activations",
      "startedAt",
      "text NOT NULL",
    );
    await addColumnIfMissing(db, "feature_activations", "expiresAt", "text");
    await addColumnIfMissing(
      db,
      "feature_activations",
      "amount",
      "double precision NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(db, "feature_activations", "paymentType", "text");
    await addColumnIfMissing(db, "feature_activations", "paymentRef", "text");
    await addColumnIfMissing(db, "feature_activations", "activatedBy", "text");
    await addColumnIfMissing(db, "feature_activations", "createdAt", "text");
    await addColumnIfMissing(db, "feature_activations", "updatedAt", "text");

    /*
     * Who turned this on: 'tenant' (self-serve from the Features page)
     * or 'admin' (a platform admin granted it directly, e.g. a comp or
     * an offline payment). Keeps admin actions auditable and lets the
     * tenant's own deactivate skip admin-granted rows.
     */
    await addColumnIfMissing(
      db,
      "feature_activations",
      "source",
      "text NOT NULL DEFAULT 'tenant'",
    );

    await addColumnIfMissing(db, "feature_activations", "adminNote", "text");

    await db.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS feature_activations_tenant_feature_idx
      ON feature_activations("tenantId", "featureKey")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS feature_activations_tenant_status_idx
      ON feature_activations("tenantId", status)
    `);

    /* =====================================================
       SUBSCRIPTION PLANS
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS subscription_plans (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

        name text NOT NULL,

        slug text NOT NULL UNIQUE,

        price double precision NOT NULL DEFAULT 0,

        "durationDays" integer,

        description text,

        features jsonb NOT NULL DEFAULT '[]'::jsonb,

        active boolean NOT NULL DEFAULT true,

        "createdAt" text NOT NULL DEFAULT NOW()::text
      )
    `);

    /*
     * First migrate old TEXT IDs if required.
     *
     * This MUST happen before subscriptions/payment requests
     * are created with UUID foreign keys.
     */
    await migrateSubscriptionPlanIds(db);

    await renameColumnIfNeeded(
      db,
      "subscription_plans",
      "durationdays",
      "durationDays",
    );

    await renameColumnIfNeeded(
      db,
      "subscription_plans",
      "createdat",
      "createdAt",
    );

    await addColumnIfMissing(
      db,
      "subscription_plans",
      "durationDays",
      "integer",
    );

    await addColumnIfMissing(db, "subscription_plans", "createdAt", "text");

    await db.query(`
      ALTER TABLE subscription_plans
      ALTER COLUMN "createdAt"
      SET DEFAULT NOW()::text
    `);

    /* =====================================================
       SUBSCRIPTIONS
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS subscriptions (
        id text PRIMARY KEY,

        "tenantId" text NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "planId" UUID NOT NULL
          REFERENCES subscription_plans(id),

        status text NOT NULL DEFAULT 'active',

        amount double precision NOT NULL DEFAULT 0,

        "startedAt" text NOT NULL,

        "expiresAt" text,

        "autoRenew" boolean NOT NULL DEFAULT false,

        "createdAt" text NOT NULL
      )
    `);

    await renameColumnIfNeeded(db, "subscriptions", "tenantid", "tenantId");

    await renameColumnIfNeeded(db, "subscriptions", "planid", "planId");

    await renameColumnIfNeeded(db, "subscriptions", "startedat", "startedAt");

    await renameColumnIfNeeded(db, "subscriptions", "expiresat", "expiresAt");

    await renameColumnIfNeeded(db, "subscriptions", "autorenew", "autoRenew");

    await renameColumnIfNeeded(db, "subscriptions", "createdat", "createdAt");

    await addColumnIfMissing(
      db,
      "subscriptions",
      "tenantId",
      `text REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(
      db,
      "subscriptions",
      "planId",
      `UUID REFERENCES subscription_plans(id)`,
    );

    await addColumnIfMissing(db, "subscriptions", "startedAt", "text");

    await addColumnIfMissing(db, "subscriptions", "expiresAt", "text");

    await addColumnIfMissing(
      db,
      "subscriptions",
      "autoRenew",
      "boolean NOT NULL DEFAULT false",
    );

    await addColumnIfMissing(db, "subscriptions", "createdAt", "text");

    await db.query(`
      CREATE INDEX IF NOT EXISTS subscriptions_tenant_idx
      ON subscriptions("tenantId")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS subscriptions_status_idx
      ON subscriptions(status)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS subscriptions_plan_idx
      ON subscriptions("planId")
    `);

    /* =====================================================
       PAYMENT REQUESTS
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS subscription_payment_requests (
        id text PRIMARY KEY,

        "tenantId" text NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "planId" UUID NOT NULL
          REFERENCES subscription_plans(id),

        amount double precision NOT NULL DEFAULT 0,

        "upiTransactionId" text NOT NULL,

        "paymentScreenshot" text,

        status text NOT NULL DEFAULT 'pending',

        "adminNote" text,

        "submittedAt" text NOT NULL,

        "reviewedAt" text,

        "reviewedBy" text
      )
    `);

    await renameColumnIfNeeded(
      db,
      "subscription_payment_requests",
      "tenantid",
      "tenantId",
    );

    await renameColumnIfNeeded(
      db,
      "subscription_payment_requests",
      "planid",
      "planId",
    );

    await renameColumnIfNeeded(
      db,
      "subscription_payment_requests",
      "upitransactionid",
      "upiTransactionId",
    );

    await renameColumnIfNeeded(
      db,
      "subscription_payment_requests",
      "paymentscreenshot",
      "paymentScreenshot",
    );

    await renameColumnIfNeeded(
      db,
      "subscription_payment_requests",
      "adminnote",
      "adminNote",
    );

    await renameColumnIfNeeded(
      db,
      "subscription_payment_requests",
      "submittedat",
      "submittedAt",
    );

    await renameColumnIfNeeded(
      db,
      "subscription_payment_requests",
      "reviewedat",
      "reviewedAt",
    );

    await renameColumnIfNeeded(
      db,
      "subscription_payment_requests",
      "reviewedby",
      "reviewedBy",
    );

    await addColumnIfMissing(
      db,
      "subscription_payment_requests",
      "tenantId",
      `text REFERENCES tenants(id) ON DELETE CASCADE`,
    );

    await addColumnIfMissing(
      db,
      "subscription_payment_requests",
      "planId",
      `UUID REFERENCES subscription_plans(id)`,
    );

    await addColumnIfMissing(
      db,
      "subscription_payment_requests",
      "upiTransactionId",
      "text",
    );

    await db.query(`
      ALTER TABLE subscription_payment_requests
      ALTER COLUMN "upiTransactionId" DROP NOT NULL
    `);

    await addColumnIfMissing(
      db,
      "subscription_payment_requests",
      "paymentScreenshot",
      "text",
    );

    await addColumnIfMissing(
      db,
      "subscription_payment_requests",
      "adminNote",
      "text",
    );

    await addColumnIfMissing(
      db,
      "subscription_payment_requests",
      "submittedAt",
      "text",
    );

    await addColumnIfMissing(
      db,
      "subscription_payment_requests",
      "reviewedAt",
      "text",
    );

    await addColumnIfMissing(
      db,
      "subscription_payment_requests",
      "reviewedBy",
      "text",
    );

    await db.query(`
      CREATE INDEX IF NOT EXISTS
      subscription_payment_requests_tenant_idx
      ON subscription_payment_requests("tenantId")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS
      subscription_payment_requests_plan_idx
      ON subscription_payment_requests("planId")
    `);

    await addColumnIfMissing(
      db,
      "subscription_payment_requests",
      "couponCode",
      "text",
    );

    await addColumnIfMissing(
      db,
      "subscription_payment_requests",
      "discountAmount",
      "double precision NOT NULL DEFAULT 0",
    );

    /* =========================================================
       FEATURE PAYMENT REQUESTS

       A tenant pays for one or more features and submits proof (UPI
       UTR and/or a screenshot). The row sits at 'pending' until a
       platform admin verifies the money and approves - only then does
       activateFeature() create the feature_activations rows.

       Deliberately a separate table from feature_activations: that
       table is the entitlement ledger read on the hot gating path, and
       it should only ever contain decided entitlements. Pending
       requests live here so getActiveFeatures() needs no change at
       all.

       "featureKeys" is a JSONB array of feature keys - one request may
       cover a bundle, paid for with a single UTR.
    ========================================================= */

    await db.query(`
      CREATE TABLE IF NOT EXISTS feature_payment_requests (
        id text PRIMARY KEY,

        "tenantId" text NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "featureKeys" jsonb NOT NULL,

        amount double precision NOT NULL DEFAULT 0,

        "couponCode" text,

        "discountAmount" double precision NOT NULL DEFAULT 0,

        "upiTransactionId" text,

        "paymentScreenshot" text,

        status text NOT NULL DEFAULT 'pending',

        "adminNote" text,

        "rejectionReason" text,

        "submittedAt" text NOT NULL,

        "reviewedAt" text,

        "reviewedBy" text
      )
    `);

    for (const [column, type] of [
      ["tenantId", `text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`],
      ["featureKeys", "jsonb NOT NULL"],
      ["amount", "double precision NOT NULL DEFAULT 0"],
      /* Platform coupon codes - same columns the plan flow writes. */
      ["couponCode", "text"],
      ["discountAmount", "double precision NOT NULL DEFAULT 0"],
      ["upiTransactionId", "text"],
      ["paymentScreenshot", "text"],
      ["status", "text NOT NULL DEFAULT 'pending'"],
      ["adminNote", "text"],
      ["rejectionReason", "text"],
      ["submittedAt", "text NOT NULL"],
      ["reviewedAt", "text"],
      ["reviewedBy", "text"],
    ]) {
      await addColumnIfMissing(db, "feature_payment_requests", column, type);
    }

    await db.query(`
      CREATE INDEX IF NOT EXISTS feature_payment_requests_status_idx
      ON feature_payment_requests(status)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS feature_payment_requests_submitted_idx
      ON feature_payment_requests("submittedAt")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS feature_payment_requests_tenant_idx
      ON feature_payment_requests("tenantId")
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS coupon_codes (
        id text PRIMARY KEY,
        code text NOT NULL UNIQUE,
        "discountType" text NOT NULL DEFAULT 'percent',
        "discountValue" double precision NOT NULL DEFAULT 0,
        "maxUses" integer,
        "usedCount" integer NOT NULL DEFAULT 0,
        active boolean NOT NULL DEFAULT true,
        "expiresAt" text,
        "createdAt" text NOT NULL
      )
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS coupon_codes_active_idx
      ON coupon_codes(active)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS
      subscription_payment_requests_status_idx
      ON subscription_payment_requests(status)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS
      subscription_payment_requests_submitted_idx
      ON subscription_payment_requests("submittedAt")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS categories_tenant_order_idx
      ON categories("tenantId", "orderIndex")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS products_tenant_name_idx
      ON products("tenantId", name)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS products_tenant_category_idx
      ON products("tenantId", "categoryId")
    `);

    await db.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS products_tenant_slug_unique
      ON products("tenantId", slug)
      WHERE slug IS NOT NULL AND TRIM(slug) <> ''
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS orders_tenant_created_idx
      ON orders("tenantId", "createdAt" DESC)
    `);

    /* =====================================================
       RETURN REQUESTS

       A customer asking to send an item back, and the business's
       answer. One row per request - an order can be re-requested only
       after a rejection, so the latest row is the live one. The
       customer snapshot is stored the same way orders store theirs so
       the row reads correctly even if the account is later removed.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS return_requests (
        id text PRIMARY KEY,

        "tenantId" text
          NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "tenantSlug" text,

        "orderId" text NOT NULL,

        "customerId" text,

        customer jsonb,

        items jsonb DEFAULT '[]'::jsonb,

        reason text,

        note text,

        status text NOT NULL DEFAULT 'requested',

        "resolutionNote" text,

        "createdAt" text NOT NULL,

        "updatedAt" text NOT NULL
      )
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS return_requests_tenant_created_idx
      ON return_requests("tenantId", "createdAt" DESC)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS return_requests_order_idx
      ON return_requests("orderId")
    `);

    /* =====================================================
       ORDER EVENTS (activity history)

       Append-only audit trail for a tenant's orders & bookings:
       status changes, payments, reschedules, staff assignment /
       reassignment, item changes and customer changes. Kept on a
       separate table so order writes never block on logging, and the
       timeline can be read per order without scanning every record.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS order_events (
        id text PRIMARY KEY,

        "tenantId" text
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "orderId" text
          REFERENCES orders(id)
          ON DELETE CASCADE,

        "eventType" text NOT NULL,

        summary text,

        detail jsonb,

        "changedBy" text,

        "changedByName" text,

        "createdAt" text NOT NULL
      )
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS order_events_order_idx
      ON order_events("tenantId", "orderId", "createdAt")
    `);

    /* =====================================================
       CUSTOMER AUTH EVENTS (login / login-attempt history)

       Every storefront OTP request, successful login and failed
       verification, so the business can see who logged in and who
       tried. Kept off the customers row so the history survives
       account changes, and read by the admin Activity page.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS customer_auth_events (
        id text PRIMARY KEY,

        "tenantId" text
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "customerId" text,

        phone text,

        "eventType" text NOT NULL,

        reason text,

        ip text,

        "userAgent" text,

        "createdAt" text NOT NULL
      )
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS customer_auth_events_tenant_idx
      ON customer_auth_events("tenantId", "createdAt")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS customer_auth_events_phone_idx
      ON customer_auth_events("tenantId", phone)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS customer_auth_events_type_idx
      ON customer_auth_events("tenantId", "eventType", "createdAt")
    `);

    /* =====================================================
       STOREFRONT VISITS (page views / traffic)

       One row per storefront page view, written best-effort by the
       /api/public/track beacon. `visitorId` is an anonymous cookie,
       `customerId` fills in once the visitor is logged in, so the
       business sees both raw traffic and named-customer visits.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS storefront_visits (
        id text PRIMARY KEY,

        "tenantId" text
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "visitorId" text,

        "sessionId" text,

        "customerId" text,

        path text,

        referrer text,

        "userAgent" text,

        device text,

        "createdAt" text NOT NULL
      )
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS storefront_visits_tenant_idx
      ON storefront_visits("tenantId", "createdAt")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS storefront_visits_visitor_idx
      ON storefront_visits("tenantId", "visitorId")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS storefront_visits_customer_idx
      ON storefront_visits("tenantId", "customerId")
    `);

    /* =====================================================
       PARTNER / TEAM COMMISSION SYSTEM

       A separate, platform-level referral program from the
       per-tenant customer Referral Rewards: partners recruit
       merchants to Indocia itself and earn commission on the
       subscription and module payments those merchants make.

       partner_accounts is every person in the program - a
       partner (team owner), a manager, or an agent. They are
       NOT `users` rows: agents never sign into a merchant
       dashboard, they sign into the partner portal, and giving
       them a tenants-scoped identity would blur that line.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS partner_accounts (
        id text PRIMARY KEY,

        phone text NOT NULL UNIQUE,

        name text,

        email text,

        "accountType" text NOT NULL DEFAULT 'partner',

        "teamOwnerId" text,

        "managerId" text,

        "recruitedBy" text,

        "referralCode" text NOT NULL UNIQUE,

        status text NOT NULL DEFAULT 'pending_approval',

        "payoutMethod" text,

        "payoutDetails" jsonb,

        "approvedBy" text,

        "approvedAt" text,

        "suspendedReason" text,

        "createdAt" text NOT NULL,

        "updatedAt" text NOT NULL
      )
    `);
    await addColumnIfMissing(db, "partner_accounts", "loginPinHash", "text");
    await addColumnIfMissing(
      db,
      "partner_accounts",
      "loginPinFailedAttempts",
      "integer NOT NULL DEFAULT 0",
    );
    await addColumnIfMissing(
      db,
      "partner_accounts",
      "loginPinLockedUntil",
      "timestamptz",
    );

    await db.query(`
      CREATE INDEX IF NOT EXISTS partner_accounts_team_idx
      ON partner_accounts("teamOwnerId")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS partner_accounts_manager_idx
      ON partner_accounts("managerId")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS partner_accounts_status_idx
      ON partner_accounts(status)
    `);

    /*
     * Explicit links between the two identity spaces. Deliberately NOT a
     * shared phone: the owner's partner account is tied to the tenant it
     * owns (and vice versa) so the portals can show the relationship
     * without either table depending on the other's number.
     */
    await addColumnIfMissing(
      db,
      "partner_accounts",
      "linkedTenantId",
      "text REFERENCES tenants(id) ON DELETE SET NULL",
    );

    await addColumnIfMissing(
      db,
      "tenants",
      "partnerAccountId",
      "text REFERENCES partner_accounts(id) ON DELETE SET NULL",
    );

    /*
     * One attribution per merchant, forever. The UNIQUE on "tenantId" is
     * the fraud guarantee: a merchant cannot be re-claimed by a second
     * partner code weeks later, and two racing signups cannot both win.
     */
    await db.query(`
      CREATE TABLE IF NOT EXISTS merchant_referrals (
        id text PRIMARY KEY,

        "tenantId" text NOT NULL UNIQUE
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        "accountId" text NOT NULL,

        "agentAccountId" text,

        "teamOwnerId" text,

        "managerId" text,

        channel text,

        "referralCode" text,

        status text NOT NULL DEFAULT 'pending',

        "rejectedReason" text,

        "firstPaymentAt" text,

        "createdAt" text NOT NULL
      )
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS merchant_referrals_account_idx
      ON merchant_referrals("accountId")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS merchant_referrals_team_idx
      ON merchant_referrals("teamOwnerId")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS merchant_referrals_status_idx
      ON merchant_referrals(status)
    `);

    /*
     * commission ledger.
     *
     * `amount` is signed: reversals write a negative row rather than
     * mutating history, so the trail of "what was earned, what was
     * clawed back" is always readable.
     *
     * The partial unique index is the idempotency key - one live
     * commission per (payment, beneficiary, type). The webhook-less
     * approval flows may run the hook more than once (a retried admin
     * click, a re-run script), and a second run must be a no-op rather
     * than double-paying. Reversal rows (reversalOfId set) are exempt so
     * a clawback can coexist with the original.
     */
    await db.query(`
      CREATE TABLE IF NOT EXISTS commissions (
        id text PRIMARY KEY,

        "tenantId" text NOT NULL,

        "accountId" text NOT NULL,

        "merchantReferralId" text,

        type text NOT NULL,

        "sourceType" text NOT NULL,

        "sourceRequestId" text NOT NULL,

        "grossAmount" double precision NOT NULL DEFAULT 0,

        rate double precision NOT NULL DEFAULT 0,

        amount double precision NOT NULL DEFAULT 0,

        currency text NOT NULL DEFAULT 'INR',

        status text NOT NULL DEFAULT 'pending',

        "periodMonth" text,

        "payoutId" text,

        "reversalOfId" text,

        note text,

        "createdAt" text NOT NULL,

        "qualifiedAt" text,

        "paidAt" text,

        "reversedAt" text
      )
    `);

    await db.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS commissions_source_unique
      ON commissions("sourceRequestId", "accountId", type)
      WHERE "reversalOfId" IS NULL
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS commissions_account_idx
      ON commissions("accountId", status)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS commissions_tenant_idx
      ON commissions("tenantId")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS commissions_payout_idx
      ON commissions("payoutId")
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS commissions_status_idx
      ON commissions(status, "periodMonth")
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS payouts (
        id text PRIMARY KEY,

        "accountId" text NOT NULL,

        "periodMonth" text NOT NULL,

        amount double precision NOT NULL DEFAULT 0,

        status text NOT NULL DEFAULT 'pending',

        method text,

        "payoutDetails" jsonb,

        reference text,

        note text,

        "createdBy" text,

        "approvedBy" text,

        "approvedAt" text,

        "paidAt" text,

        "rejectedReason" text,

        "createdAt" text NOT NULL
      )
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS payouts_account_idx
      ON payouts("accountId", status)
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS payouts_period_idx
      ON payouts("periodMonth", status)
    `);

    /*
     * Single-row (id = 'default') jsonb config so every rate and rule is
     * editable from the platform admin without a deploy. The row is
     * seeded with conservative defaults; the reader merges missing keys
     * over the defaults so an older row keeps working after a new rule
     * is introduced.
     */
    await db.query(`
      CREATE TABLE IF NOT EXISTS partner_commission_settings (
        id text PRIMARY KEY,

        settings jsonb NOT NULL DEFAULT '{}'::jsonb,

        "updatedBy" text,

        "updatedAt" text NOT NULL
      )
    `);

    await db.query(
      `
        INSERT INTO partner_commission_settings (id, settings, "updatedAt")
        VALUES ('default', $1::jsonb, $2)
        ON CONFLICT (id) DO NOTHING
      `,
      [
        JSON.stringify({
          directPartnerRate: 0.2,
          agentRate: 0.15,
          teamOwnerRate: 0.05,
          managerRate: 0,
          commissionOnSubscriptions: true,
          commissionOnFeatures: true,
          excludedFeatureKeys: [],
          minPaymentAmount: 1,
          attributionWindowDays: 30,
          qualificationHoldDays: 7,
          payoutMinimum: 100,
          requirePartnerApproval: true,
        }),
        new Date().toISOString(),
      ],
    );

    /* =====================================================
       SEED PLANS
    ===================================================== */

    await seedSubscriptionPlans(db);

    /* =====================================================
       STOREFRONT PRO → FEATURE-LEVEL SPLIT

       Copy legacy storefrontPro activations onto the new
       premiumStorefront / unlimitedCatalog rows, backfill paid
       tenants that predate the old feature, and retire the old
       card. Idempotent: re-runs only fill gaps.
    ===================================================== */

    await migrateStorefrontProSplit(db);

    await migratePlanFeatureCopy(db);

    /* =====================================================
       SYNC TENANT SUBSCRIPTION SUMMARY
    ===================================================== */

    /*
     * Keep the tenant summary fields synchronized with the
     * actual subscriptions table.
     */
    await db.query(`
      UPDATE tenants t
      SET
        "subscriptionPlan" = s."planId",
        "subscriptionStatus" = s.status,
        "subscriptionStartedAt" =
          CASE
            WHEN s."startedAt" IS NULL OR s."startedAt" = ''
            THEN NULL
            ELSE s."startedAt"::timestamp
          END,
        "subscriptionExpiresAt" =
          CASE
            WHEN s."expiresAt" IS NULL OR s."expiresAt" = ''
            THEN NULL
            ELSE s."expiresAt"::timestamp
          END,
        "subscriptionAutoRenew" = s."autoRenew"
      FROM subscriptions s
      WHERE s.id = t."subscriptionId"
    `);

    /* =====================================================
       WHATSAPP MESSAGE HISTORY

       One row per manual admin send. `status` starts as 'pending',
       moves to 'sent' when the SMS hook accepts it, and is updated
       to 'delivered'/'failed' when the hook reports back.
    ===================================================== */

    await db.query(`
      CREATE TABLE IF NOT EXISTS whatsapp_messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

        "recipientType" text NOT NULL,
        "recipientId" text,
        "recipientLabel" text,
        phone text NOT NULL,

        sender text NOT NULL,
        template text NOT NULL,
        variables jsonb NOT NULL DEFAULT '{}'::jsonb,

        status text NOT NULL DEFAULT 'pending',
        error text,
        "providerMessageId" text,

        "sentBy" text,
        "sentAt" timestamptz NOT NULL DEFAULT NOW(),
        "deliveredAt" timestamptz
      )
    `);

    /* Backfill for databases that already have the table from an earlier deploy. */
    if (!(await columnExists(db, "whatsapp_messages", "providerMessageId"))) {
      await db.query(`
        ALTER TABLE whatsapp_messages
        ADD COLUMN "providerMessageId" text
      `);
    }

    await db.query(`
      CREATE INDEX IF NOT EXISTS whatsapp_messages_sent_at_idx
      ON whatsapp_messages("sentAt" DESC)
    `);

    /* =====================================================
       BACKFILL TENANT CREATION DATES

       Stores created before tenants."createdAt" existed get the
       earliest timestamp recorded against them (owner account,
       customer, order or storefront visit). Stores with no such
       activity fall back to now. Runs at the end so every source
       table exists on a fresh database.
    ===================================================== */
    await db.query(`
      UPDATE tenants t
      SET "createdAt" = COALESCE(
        (
          SELECT MIN(activity."createdAt"::timestamptz)
          FROM (
            SELECT "createdAt" FROM users
             WHERE "tenantId" = t.id
               AND "createdAt" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
            UNION ALL
            SELECT "createdAt" FROM customers
             WHERE "tenantId" = t.id
               AND "createdAt" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
            UNION ALL
            SELECT "createdAt" FROM orders
             WHERE "tenantId" = t.id
               AND "createdAt" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
            UNION ALL
            SELECT "createdAt" FROM storefront_visits
             WHERE "tenantId" = t.id
               AND "createdAt" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
          ) activity
        ),
        NOW()
      )
      WHERE t."createdAt" IS NULL
    `);

    /* Every new store gets its creation time automatically. */
    await db.query(`
      ALTER TABLE tenants
      ALTER COLUMN "createdAt" SET DEFAULT NOW()
    `);
  })().catch((error) => {
    cached.schemaPromise = null;

    console.error("❌ DATABASE SCHEMA ERROR:", error);

    throw error;
  });

  return cached.schemaPromise;
}
