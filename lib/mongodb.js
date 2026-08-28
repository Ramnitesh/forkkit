import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;

if (!connectionString) {
  throw new Error("Missing DATABASE_URL or POSTGRES_URL environment variable.");
}

let cached = global._pgPool;

if (!cached) {
  cached = global._pgPool = {
    pool: null,
    schemaPromise: null,
  };
}

export function getDb() {
  if (!cached.pool) {
    cached.pool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
  }

  return cached.pool;
}

export async function ensureSchema() {
  if (cached.schemaPromise) {
    return cached.schemaPromise;
  }

  cached.schemaPromise = (async () => {
    const db = getDb();

    await db.query(`
      /* =========================================================
         TENANTS / BUSINESS
      ========================================================= */

      CREATE TABLE IF NOT EXISTS tenants (
        id text PRIMARY KEY,
        slug text NOT NULL UNIQUE,
        name text NOT NULL,
        tagline text,
        template text DEFAULT 'bakery',
        logo text,
        banner text,
        primaryColor text,
        accentColor text,
        bgTint text,

        /* BUSINESS CONTACT DETAILS */
        whatsappNumber text,
        phone text,
        email text,
        address text,

        businessHours jsonb,

        deliveryFee double precision DEFAULT 0,
        minOrder double precision DEFAULT 0,
        prepTimeMins integer DEFAULT 30,

        socialLinks jsonb,

        seoTitle text,
        seoDesc text,

        subscriptionId text
      );

      ALTER TABLE tenants
      ADD COLUMN IF NOT EXISTS template text DEFAULT 'bakery';

      ALTER TABLE tenants
      ADD COLUMN IF NOT EXISTS subscriptionId text;

      ALTER TABLE tenants
      ADD COLUMN IF NOT EXISTS whatsappNumber text;

      ALTER TABLE tenants
      ADD COLUMN IF NOT EXISTS phone text;

      ALTER TABLE tenants
      ADD COLUMN IF NOT EXISTS email text;

      ALTER TABLE tenants
      ADD COLUMN IF NOT EXISTS address text;


      /* =========================================================
         CATEGORIES
      ========================================================= */

      CREATE TABLE IF NOT EXISTS categories (
        id text PRIMARY KEY,
        tenantId text REFERENCES tenants(id) ON DELETE CASCADE,
        name text,
        order_index integer,
        icon text
      );

      ALTER TABLE categories
      ADD COLUMN IF NOT EXISTS customVariants jsonb DEFAULT '[]'::jsonb;

      ALTER TABLE categories
      ADD COLUMN IF NOT EXISTS customAddons jsonb DEFAULT '[]'::jsonb;

      ALTER TABLE categories
      ADD COLUMN IF NOT EXISTS customFlags jsonb DEFAULT '{}'::jsonb;


      /* =========================================================
         PRODUCTS
      ========================================================= */

      CREATE TABLE IF NOT EXISTS products (
        id text PRIMARY KEY,
        tenantId text REFERENCES tenants(id) ON DELETE CASCADE,
        categoryId text REFERENCES categories(id),
        name text,
        description text,
        images jsonb,
        price double precision,
        discountPrice double precision,
        rating double precision,
        badges jsonb,
        available boolean,
        diet text,
        allowCakeMessage boolean,
        variants jsonb,
        addons jsonb
      );

      ALTER TABLE products
      ADD COLUMN IF NOT EXISTS diet text;


      /* =========================================================
         USERS / LOGIN ACCOUNTS
      ========================================================= */

      CREATE TABLE IF NOT EXISTS users (
        id text PRIMARY KEY,

        tenantId text
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        email text UNIQUE,

        passwordHash text,

        name text,

        /* LOGIN USER PHONE */
        phone text,

        role text,

        googleId text
      );

      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS phone text;

      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS googleId text;

      CREATE UNIQUE INDEX IF NOT EXISTS users_google_id_unique
      ON users(googleId)
      WHERE googleId IS NOT NULL;

      CREATE INDEX IF NOT EXISTS users_tenant_idx
      ON users(tenantId);

      CREATE INDEX IF NOT EXISTS users_email_idx
      ON users(email);


      /* =========================================================
         ORDERS
      ========================================================= */

      CREATE TABLE IF NOT EXISTS orders (
        id text PRIMARY KEY,
        tenantId text REFERENCES tenants(id) ON DELETE CASCADE,
        tenantSlug text,
        customer jsonb,
        mode text,
        scheduledAt text,
        occasion text,
        cakeMessage text,
        notes text,
        items jsonb,
        subtotal double precision,
        deliveryFee double precision,
        total double precision,
        status text,
        createdAt text
      );


      /* =========================================================
         SUBSCRIPTION PLANS
      ========================================================= */

      CREATE TABLE IF NOT EXISTS subscription_plans (
        id text PRIMARY KEY,
        name text NOT NULL,
        slug text NOT NULL UNIQUE,
        price double precision NOT NULL DEFAULT 0,
        durationDays integer,
        description text,
        features jsonb NOT NULL DEFAULT '[]'::jsonb,
        active boolean NOT NULL DEFAULT true,
        createdAt text NOT NULL
      );


      /* =========================================================
         SUBSCRIPTIONS
      ========================================================= */

      CREATE TABLE IF NOT EXISTS subscriptions (
        id text PRIMARY KEY,

        tenantId text NOT NULL
          REFERENCES tenants(id)
          ON DELETE CASCADE,

        planId text NOT NULL
          REFERENCES subscription_plans(id),

        status text NOT NULL DEFAULT 'active',

        amount double precision NOT NULL DEFAULT 0,

        startedAt text NOT NULL,

        expiresAt text,

        autoRenew boolean NOT NULL DEFAULT false,

        createdAt text NOT NULL
      );

      CREATE INDEX IF NOT EXISTS subscriptions_tenant_idx
      ON subscriptions(tenantId);

      CREATE INDEX IF NOT EXISTS subscriptions_status_idx
      ON subscriptions(status);


      /* =========================================================
         DEFAULT PLANS
      ========================================================= */

      INSERT INTO subscription_plans (
        id,
        name,
        slug,
        price,
        durationDays,
        description,
        features,
        active,
        createdAt
      )
      VALUES
      (
        'plan_free',
        'Free',
        'free',
        0,
        NULL,
        'Free Indocia plan',
        '[
          "Online storefront",
          "Product management",
          "Category management",
          "Order management",
          "WhatsApp ordering"
        ]'::jsonb,
        true,
        NOW()::text
      ),
      (
        'plan_basic',
        'Basic',
        'basic',
        999,
        365,
        'Basic annual plan',
        '[
          "Everything in Free",
          "Custom branding",
          "Offers",
          "Basic analytics",
          "More customization"
        ]'::jsonb,
        true,
        NOW()::text
      ),
      (
        'plan_pro',
        'Pro',
        'pro',
        1999,
        365,
        'Pro annual plan',
        '[
          "Everything in Basic",
          "Advanced analytics",
          "Premium templates",
          "Priority support",
          "Premium features"
        ]'::jsonb,
        true,
        NOW()::text
      )
      ON CONFLICT (slug) DO NOTHING;
    `);
  })();

  return cached.schemaPromise;
}
