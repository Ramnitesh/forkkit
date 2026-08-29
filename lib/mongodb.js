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
   CHECK COLUMN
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

/* =========================================================
   SAFE COLUMN MIGRATION
========================================================= */

/*
 * PostgreSQL folds unquoted identifiers to lowercase.
 *
 * Example:
 *
 *   customVariants
 *
 * becomes:
 *
 *   customvariants
 *
 * We want:
 *
 *   "customVariants"
 *
 * This helper safely handles all cases:
 *
 * 1. old exists, new doesn't exist
 *      -> rename
 *
 * 2. old doesn't exist, new exists
 *      -> nothing
 *
 * 3. both exist
 *      -> copy old data into new where new is NULL
 *      -> remove old duplicate
 *
 * 4. neither exists
 *      -> nothing
 */
async function renameColumnIfNeeded(db, tableName, oldColumn, newColumn) {
  const oldExists = await columnExists(db, tableName, oldColumn);

  const newExists = await columnExists(db, tableName, newColumn);

  if (!oldExists && !newExists) {
    return;
  }

  /* =======================================================
     ONLY OLD COLUMN EXISTS
  ======================================================= */

  if (oldExists && !newExists) {
    await db.query(
      `
        ALTER TABLE "${tableName}"
        RENAME COLUMN "${oldColumn}"
        TO "${newColumn}"
      `,
    );

    console.log(`✅ Renamed ${tableName}.${oldColumn} → ${newColumn}`);

    return;
  }

  /* =======================================================
     ONLY NEW COLUMN EXISTS
  ======================================================= */

  if (!oldExists && newExists) {
    return;
  }

  /* =======================================================
     BOTH COLUMNS EXIST
  ======================================================= */

  if (oldExists && newExists) {
    console.warn(
      `⚠️ Both ${tableName}.${oldColumn} and ${tableName}.${newColumn} exist. Merging columns...`,
    );

    /*
     * Copy old values into new values only when the new
     * column is NULL.
     *
     * This prevents overwriting the already-correct
     * camelCase column.
     */
    await db.query(`
      UPDATE "${tableName}"
      SET "${newColumn}" = "${oldColumn}"
      WHERE "${newColumn}" IS NULL
        AND "${oldColumn}" IS NOT NULL
    `);

    /*
     * Remove duplicate lowercase column.
     */
    await db.query(`
      ALTER TABLE "${tableName}"
      DROP COLUMN "${oldColumn}"
    `);

    console.log(`✅ Merged ${tableName}.${oldColumn} → ${newColumn}`);
  }
}

/* =========================================================
   ENSURE COLUMN
========================================================= */

async function addColumnIfMissing(db, tableName, columnName, definition) {
  await db.query(`
    ALTER TABLE "${tableName}"
    ADD COLUMN IF NOT EXISTS "${columnName}" ${definition}
  `);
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

    /* =====================================================
       UUID SUPPORT
    ===================================================== */

    await db.query(`
      CREATE EXTENSION IF NOT EXISTS pgcrypto;
    `);

    /* =====================================================
       TENANTS / BUSINESS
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
      );
    `);

    /* =====================================================
       TENANT MIGRATION
    ===================================================== */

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

    /* =====================================================
       TENANT SUBSCRIPTION FIELDS
    ===================================================== */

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
      );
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

    /*
     * IMPORTANT:
     *
     * These are quoted now.
     *
     * Do NOT use:
     *
     * ADD COLUMN customVariants
     *
     * because PostgreSQL turns that into:
     *
     * customvariants
     */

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

    /*
     * Migrate any old lowercase columns.
     *
     * If both exist, data is merged and lowercase
     * duplicate is removed.
     */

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
      );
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
      );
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
      WHERE "googleId" IS NOT NULL;
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS users_tenant_idx
      ON users("tenantId");
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS users_email_idx
      ON users(email);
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
      );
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

        "durationDays" integer NOT NULL DEFAULT 365,

        description text,

        features jsonb NOT NULL DEFAULT '[]'::jsonb,

        active boolean NOT NULL DEFAULT true,

        "createdAt" text NOT NULL DEFAULT NOW()::text
      );
    `);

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
      "integer NOT NULL DEFAULT 365",
    );

    await addColumnIfMissing(db, "subscription_plans", "createdAt", "text");

    await db.query(`
      ALTER TABLE subscription_plans
      ALTER COLUMN "createdAt"
      SET DEFAULT NOW()::text;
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
      );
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
      ON subscriptions("tenantId");
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS subscriptions_status_idx
      ON subscriptions(status);
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS subscriptions_plan_idx
      ON subscriptions("planId");
    `);

    /* =====================================================
       SUBSCRIPTION PAYMENT REQUESTS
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
      );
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
      ON subscription_payment_requests("tenantId");
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS
      subscription_payment_requests_plan_idx
      ON subscription_payment_requests("planId");
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS
      subscription_payment_requests_status_idx
      ON subscription_payment_requests(status);
    `);

    await db.query(`
      CREATE INDEX IF NOT EXISTS
      subscription_payment_requests_submitted_idx
      ON subscription_payment_requests("submittedAt");
    `);

    /* =====================================================
       SEED PLANS SAFELY

       NEVER DELETE EXISTING PLANS.
    ===================================================== */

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
          365,
          'Free Indocia plan',
          $1::jsonb,
          true,
          NOW()::text
        )
        ON CONFLICT (slug) DO NOTHING;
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
        ON CONFLICT (slug) DO NOTHING;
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
        ON CONFLICT (slug) DO NOTHING;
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

    /* =====================================================
       VERIFY PLANS
    ===================================================== */

    const plansResult = await db.query(`
      SELECT
        id,
        name,
        slug,
        price,
        "durationDays",
        description,
        features,
        active,
        "createdAt"
      FROM subscription_plans
      ORDER BY price ASC;
    `);

    console.log(
      "✅ Subscription plans:",
      plansResult.rows.map((plan) => ({
        id: plan.id,
        name: plan.name,
        slug: plan.slug,
        price: plan.price,
      })),
    );

    /* =====================================================
       VERIFY CATEGORY COLUMNS
    ===================================================== */

    const categoryColumns = await db.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'categories'
      ORDER BY ordinal_position;
    `);

    console.log(
      "✅ Categories columns:",
      categoryColumns.rows.map((row) => row.column_name),
    );

    console.log("✅ Database schema ready");
  })().catch((error) => {
    /*
     * Allow a failed schema initialization to be retried.
     */
    cached.schemaPromise = null;

    console.error("❌ DATABASE SCHEMA ERROR:", error);

    throw error;
  });

  return cached.schemaPromise;
}
