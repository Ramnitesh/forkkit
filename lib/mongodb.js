import { Pool } from "pg";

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
    cached.pool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });

    cached.pool.on("error", (error) => {
      console.error("PostgreSQL pool error:", error);
    });
  }

  return cached.pool;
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

    console.log(`✅ Renamed ${tableName}.${oldColumn} → ${newColumn}`);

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

    console.log(`✅ Merged ${tableName}.${oldColumn} → ${newColumn}`);
  }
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
    console.log("✅ subscription_plans.id is already UUID");

    return;
  }

  console.log("🔄 Migrating subscription_plans.id from TEXT to UUID...");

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

  console.log("✅ subscription_plans UUID migration completed");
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
        'Basic annual plan',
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
        "📸 Unlimited Product Photos",
        "🛠️ On-demand Storefront Customization",
        "🚫 No Ads On Storefront",
        "📞 Quick Support",
        "🤝 Storefront Setup Support & Assistance",
        "👨‍💼 Staff / Team Access",
        "🔐 Role-Based Dashboard Access",
        "📦 Unlimited WhatsApp Order",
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
      ]),
    ],
  );
}

/* =========================================================
   ENSURE SCHEMA
========================================================= */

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

        "subscriptionId" text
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

        addons jsonb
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

    await db.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS users_google_id_unique
      ON users("googleId")
      WHERE "googleId" IS NOT NULL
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

    await addColumnIfMissing(db, "orders", "deliveryFee", "double precision");

    await addColumnIfMissing(db, "orders", "createdAt", "text");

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

    /* =====================================================
       SEED PLANS
    ===================================================== */

    await seedSubscriptionPlans(db);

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
       VERIFY
    ===================================================== */

    const plansResult = await db.query(`
      SELECT
        id,
        name,
        slug,
        price,
        "durationDays",
        active
      FROM subscription_plans
      ORDER BY price ASC
    `);

    console.log(
      "✅ Subscription plans:",
      plansResult.rows.map((plan) => ({
        id: plan.id,
        name: plan.name,
        slug: plan.slug,
        price: plan.price,
        durationDays: plan.durationDays,
      })),
    );

    const categoryColumns = await db.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'categories'
      ORDER BY ordinal_position
    `);

    console.log(
      "✅ Categories columns:",
      categoryColumns.rows.map((row) => row.column_name),
    );

    const planIdType = await db.query(`
      SELECT
        data_type,
        udt_name
      FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'subscription_plans'
        AND column_name = 'id'
    `);

    console.log("✅ subscription_plans.id type:", planIdType.rows[0]);

    const subscriptionPlanIdType = await db.query(`
      SELECT
        data_type,
        udt_name
      FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'subscriptions'
        AND column_name = 'planId'
    `);

    console.log(
      "✅ subscriptions.planId type:",
      subscriptionPlanIdType.rows[0],
    );

    console.log("✅ Database schema ready");
  })().catch((error) => {
    cached.schemaPromise = null;

    console.error("❌ DATABASE SCHEMA ERROR:", error);

    throw error;
  });

  return cached.schemaPromise;
}
