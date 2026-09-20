import { NextResponse } from "next/server";
import crypto from "crypto";

import { getDb, ensureSchema } from "@/lib/mongodb";
import { extractToken, verifyToken } from "@/lib/auth";
import { normalizeProductType, isServiceTemplate } from "@/lib/product-types";

/* =========================================================
   HELPERS
========================================================= */

function json(data, status = 200) {
  return NextResponse.json(data, { status });
}

/* =========================================================
   UUID VALIDATION
========================================================= */

function isValidUUID(value) {
  if (!value) return false;

  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    String(value),
  );
}

function normalizeText(value) {
  return String(value ?? "").trim();
}

function normalizeName(value) {
  return normalizeText(value).toLowerCase();
}

function parseOptionalNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  const cleaned = String(value).replace(/[^0-9.+\-]/g, "");

  if (!cleaned || cleaned === "." || cleaned === "-") {
    return null;
  }

  const parsed = Number(cleaned);

  return Number.isFinite(parsed) ? parsed : null;
}

function parseBooleanField(value) {
  if (typeof value === "boolean") {
    return value;
  }

  if (value === null || value === undefined || value === "") {
    return null;
  }

  const text = String(value).trim().toLowerCase();

  if (["true", "1", "yes", "y"].includes(text)) {
    return true;
  }

  if (["false", "0", "no", "n"].includes(text)) {
    return false;
  }

  return null;
}

function parseDiet(value, template) {
  const normalized = normalizeText(value).toLowerCase();

  if (!normalized) {
    return null;
  }

  if (
    isServiceTemplate(template) &&
    ["men", "women", "unisex"].includes(normalized)
  ) {
    return normalized;
  }

  if (!isServiceTemplate(template) && ["veg", "nonveg"].includes(normalized)) {
    return normalized;
  }

  return null;
}

function parseBadges(value) {
  if (Array.isArray(value)) {
    return value.map((entry) => normalizeText(entry)).filter(Boolean);
  }

  if (!value && value !== 0) {
    return [];
  }

  return String(value)
    .split(/[|,;\n]/)
    .map((entry) => normalizeText(entry))
    .filter(Boolean);
}

/* =========================================================
   GET AUTHENTICATED USER
========================================================= */

async function getAuthenticatedUser(request) {
  try {
    const token = extractToken(request);

    if (!token) {
      console.error("PLATFORM AUTH: Token not found");
      return null;
    }

    const payload = verifyToken(token);

    if (!payload?.userId) {
      console.error("PLATFORM AUTH: Invalid token payload");
      return null;
    }

    const db = getDb();

    const result = await db.query(
      `
        SELECT
          id,
          "tenantId",
          email,
          name,
          phone,
          role
        FROM users
        WHERE id = $1
        LIMIT 1
      `,
      [payload.userId],
    );

    const user = result.rows[0] || null;

    if (!user) {
      console.error("PLATFORM AUTH: User not found:", payload.userId);

      return null;
    }

    return user;
  } catch (error) {
    console.error("PLATFORM AUTH ERROR:", error);

    return null;
  }
}

/* =========================================================
   REQUIRE PLATFORM ADMIN
========================================================= */

async function requirePlatformAdmin(request) {
  const user = await getAuthenticatedUser(request);

  if (!user) {
    return {
      ok: false,
      response: json(
        {
          error: "Authentication required.",
        },
        401,
      ),
    };
  }

  if (user.role !== "admin") {
    return {
      ok: false,
      response: json(
        {
          error: "Platform admin access required.",
        },
        403,
      ),
    };
  }

  if (user.tenantId !== null && user.tenantId !== undefined) {
    return {
      ok: false,
      response: json(
        {
          error: "Platform admin cannot belong to a tenant.",
        },
        403,
      ),
    };
  }

  return {
    ok: true,
    user,
  };
}

/* =========================================================
   GET SUBSCRIPTION FOR TENANT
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
        s."tenantId",
        s."planId",
        s.status,
        s.amount,
        s."startedAt",
        s."expiresAt",
        s."autoRenew",
        s."createdAt",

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
   CREATE FREE SUBSCRIPTION
========================================================= */

async function createFreeSubscription(tenantId) {
  const db = getDb();

  const existing = await getTenantSubscription(tenantId);

  if (existing) {
    return existing;
  }

  const planResult = await db.query(
    `
      SELECT
        id,
        name,
        slug,
        price,
        "durationDays",
        description,
        features,
        active
      FROM subscription_plans
      WHERE slug = 'free'
      LIMIT 1
    `,
  );

  const freePlan = planResult.rows[0];

  if (!freePlan) {
    throw new Error("Free subscription plan not found.");
  }

  if (!freePlan.active) {
    throw new Error("Free subscription plan is inactive.");
  }

  if (Number(freePlan.price) > 0) {
    throw new Error("The plan marked as free has a price greater than zero.");
  }

  const subscriptionId = crypto.randomUUID();

  const now = new Date().toISOString();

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
    [subscriptionId, tenantId, freePlan.id, now],
  );

  await db.query(
    `
      UPDATE tenants
      SET "subscriptionId" = $1
      WHERE id = $2
    `,
    [subscriptionId, tenantId],
  );

  return getTenantSubscription(tenantId);
}

/* =========================================================
   CHANGE SUBSCRIPTION
========================================================= */

async function changeTenantSubscription(tenantId, planId) {
  const db = getDb();

  if (!isValidUUID(planId)) {
    throw new Error("Invalid subscription plan ID.");
  }

  const planResult = await db.query(
    `
      SELECT
        id,
        name,
        slug,
        price,
        "durationDays",
        description,
        features,
        active
      FROM subscription_plans
      WHERE id = $1
      LIMIT 1
    `,
    [planId],
  );

  const plan = planResult.rows[0];

  if (!plan) {
    throw new Error("Subscription plan not found.");
  }

  if (!plan.active) {
    throw new Error("Subscription plan is inactive.");
  }

  const subscriptionId = crypto.randomUUID();

  const startedAt = new Date();

  let expiresAt = null;

  if (Number(plan.price) > 0 && Number(plan.durationDays) > 0) {
    expiresAt = new Date(startedAt);

    expiresAt.setDate(expiresAt.getDate() + Number(plan.durationDays));
  }

  const startedAtText = startedAt.toISOString();

  const expiresAtText = expiresAt ? expiresAt.toISOString() : null;

  /*
   * Replace previous active subscription.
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
      planId,
      Number(plan.price),
      startedAtText,
      expiresAtText,
    ],
  );

  await db.query(
    `
      UPDATE tenants
      SET "subscriptionId" = $1
      WHERE id = $2
    `,
    [subscriptionId, tenantId],
  );

  return getTenantSubscription(tenantId);
}

/* =========================================================
   GET
========================================================= */

export async function GET(request) {
  try {
    await ensureSchema();

    const auth = await requirePlatformAdmin(request);

    if (!auth.ok) {
      return auth.response;
    }

    const url = new URL(request.url);

    const action = url.searchParams.get("action") || "dashboard";

    const db = getDb();

    /* =====================================================
       CURRENT ADMIN
    ===================================================== */

    if (action === "me") {
      return json({
        user: auth.user,
      });
    }

    /* =====================================================
       DASHBOARD
    ===================================================== */

    if (action === "dashboard") {
      const [
        tenantsResult,
        usersResult,
        activeResult,
        freeResult,
        expiredResult,
        revenueResult,
      ] = await Promise.all([
        db.query(`
          SELECT COUNT(*)::integer AS count
          FROM tenants
        `),

        db.query(`
          SELECT COUNT(*)::integer AS count
          FROM users
        `),

        db.query(`
          SELECT COUNT(*)::integer AS count
          FROM subscriptions
          WHERE status = 'active'
            AND (
              "expiresAt" IS NULL
              OR "expiresAt"::timestamp > NOW()
            )
        `),

        db.query(`
          SELECT COUNT(*)::integer AS count
          FROM subscriptions s

          INNER JOIN subscription_plans p
            ON p.id = s."planId"

          WHERE s.status = 'active'
            AND p.slug = 'free'
        `),

        db.query(`
          SELECT COUNT(*)::integer AS count
          FROM subscriptions
          WHERE status = 'active'
            AND "expiresAt" IS NOT NULL
            AND "expiresAt"::timestamp <= NOW()
        `),

        db.query(`
          SELECT
            COALESCE(
              SUM(amount),
              0
            )::double precision AS total

          FROM subscriptions

          WHERE status IN (
            'active',
            'replaced'
          )

          AND amount > 0
        `),
      ]);

      return json({
        dashboard: {
          tenants: Number(tenantsResult.rows[0].count),

          users: Number(usersResult.rows[0].count),

          activeSubscriptions: Number(activeResult.rows[0].count),

          freeTenants: Number(freeResult.rows[0].count),

          expiredSubscriptions: Number(expiredResult.rows[0].count),

          revenue: Number(revenueResult.rows[0].total),
        },
      });
    }

    /* =====================================================
       PLANS
    ===================================================== */

    if (action === "plans") {
      const result = await db.query(`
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
          ORDER BY
            price ASC,
            "createdAt" ASC
        `);

      return json({
        plans: result.rows,
      });
    }

    if (action === "referral-codes") {
      const result = await db.query(`
        SELECT
          id,
          code,
          "discountType" AS "discountType",
          "discountValue" AS "discountValue",
          "maxUses" AS "maxUses",
          "usedCount" AS "usedCount",
          active,
          "expiresAt" AS "expiresAt",
          "createdAt" AS "createdAt"
        FROM referral_codes
        ORDER BY "createdAt" DESC
      `);

      return json({ referralCodes: result.rows });
    }

    /* =====================================================
       TENANTS
    ===================================================== */

    if (action === "tenants") {
      const result = await db.query(`
          SELECT
            t.id,
            t.slug,
            t.name,
            t.email,
            t.phone,
            t.address,
            t.template,
            t."subscriptionId",

            s.status AS "subscriptionStatus",
            s.amount AS "subscriptionAmount",
            s."startedAt" AS "subscriptionStartedAt",
            s."expiresAt" AS "subscriptionExpiresAt",

            p.id AS "planId",
            p.name AS "planName",
            p.slug AS "planSlug"

          FROM tenants t

          LEFT JOIN subscriptions s
            ON s.id = t."subscriptionId"

          LEFT JOIN subscription_plans p
            ON p.id = s."planId"

          ORDER BY t.name ASC
        `);

      return json({
        tenants: result.rows,
      });
    }

    /* =====================================================
       SINGLE TENANT
    ===================================================== */

    if (action === "tenant") {
      const tenantId = url.searchParams.get("tenantId");

      if (!tenantId) {
        return json(
          {
            error: "tenantId is required.",
          },
          400,
        );
      }

      const tenantResult = await db.query(
        `
            SELECT *
            FROM tenants
            WHERE id = $1
            LIMIT 1
          `,
        [tenantId],
      );

      if (!tenantResult.rows[0]) {
        return json(
          {
            error: "Tenant not found.",
          },
          404,
        );
      }

      const usersResult = await db.query(
        `
            SELECT
              id,
              email,
              name,
              role,
              phone,
              "tenantId"
            FROM users
            WHERE "tenantId" = $1
            ORDER BY
              name ASC NULLS LAST
          `,
        [tenantId],
      );

      const subscriptionsResult = await db.query(
        `
            SELECT
              s.*,
              p.name AS "planName",
              p.slug AS "planSlug"
            FROM subscriptions s

            INNER JOIN subscription_plans p
              ON p.id = s."planId"

            WHERE s."tenantId" = $1

            ORDER BY
              s."createdAt" DESC
          `,
        [tenantId],
      );

      return json({
        tenant: tenantResult.rows[0],

        users: usersResult.rows,

        subscriptions: subscriptionsResult.rows,
      });
    }

    /* =====================================================
       BULK DATA STATE
    ===================================================== */

    if (action === "bulk-data") {
      const tenantId = url.searchParams.get("tenantId");

      if (!tenantId) {
        return json(
          {
            error: "tenantId is required.",
          },
          400,
        );
      }

      const tenantResult = await db.query(
        `
          SELECT
            id,
            name,
            slug,
            email,
            phone,
            address,
            template
          FROM tenants
          WHERE id = $1
          LIMIT 1
        `,
        [tenantId],
      );

      const tenant = tenantResult.rows[0];

      if (!tenant) {
        return json(
          {
            error: "Tenant not found.",
          },
          404,
        );
      }

      const categoriesResult = await db.query(
        `
          SELECT
            id,
            name,
            "orderIndex" AS "order",
            icon
          FROM categories
          WHERE "tenantId" = $1
          ORDER BY "orderIndex" ASC, name ASC
        `,
        [tenantId],
      );

      const productsResult = await db.query(
        `
          SELECT
            p.id,
            p.name,
            p.price,
            p."discountPrice",
            p.available,
            p.diet,
            p."categoryId",
            c.name AS "categoryName"
          FROM products p
          LEFT JOIN categories c
            ON c.id = p."categoryId"
          WHERE p."tenantId" = $1
          ORDER BY p.name ASC
        `,
        [tenantId],
      );

      return json({
        tenant,
        categories: categoriesResult.rows,
        products: productsResult.rows,
      });
    }

    /* =====================================================
       USERS
    ===================================================== */

    if (action === "users") {
      const result = await db.query(`
          SELECT
            u.id,
            u.email,
            u.name,
            u.role,
            u."tenantId",

            t.name AS "tenantName",
            t.slug AS "tenantSlug"

          FROM users u

          LEFT JOIN tenants t
            ON t.id = u."tenantId"

          ORDER BY
            u.name ASC NULLS LAST
        `);

      return json({
        users: result.rows,
      });
    }

    /* =====================================================
       SUBSCRIPTIONS
    ===================================================== */

    if (action === "subscriptions") {
      const result = await db.query(`
          SELECT
            s.id,
            s."tenantId",
            s."planId",
            s.status,
            s.amount,
            s."startedAt",
            s."expiresAt",
            s."autoRenew",
            s."createdAt",

            t.name AS "tenantName",
            t.slug AS "tenantSlug",

            p.name AS "planName",
            p.slug AS "planSlug",
            p.price AS "planPrice"

          FROM subscriptions s

          INNER JOIN tenants t
            ON t.id = s."tenantId"

          INNER JOIN subscription_plans p
            ON p.id = s."planId"

          ORDER BY
            s."createdAt" DESC
        `);

      return json({
        subscriptions: result.rows,
      });
    }

    /* =====================================================
     SUBSCRIPTION PAYMENT REQUESTS
    ===================================================== */

    if (action === "subscription-payment-requests") {
      const result = await db.query(`
    SELECT
      spr.id,
      spr."tenantId",
      spr."planId",

      spr.amount,
      spr."referralCode",
      spr."discountAmount",
      spr."upiTransactionId",
      spr."paymentScreenshot",

      spr.status,
      spr."adminNote",

      spr."submittedAt",
      spr."reviewedAt",
      spr."reviewedBy",

      t.name AS "tenantName",
      t.slug AS "tenantSlug",

      p.name AS "planName",
      p.slug AS "planSlug",
      p.price AS "planPrice",
      p."durationDays" AS "durationDays",
      p.description AS "planDescription",
      p.features AS "planFeatures"

    FROM subscription_payment_requests spr

    INNER JOIN tenants t
      ON t.id = spr."tenantId"

    INNER JOIN subscription_plans p
      ON p.id = spr."planId"

    ORDER BY
      CASE
        WHEN spr.status = 'pending' THEN 0
        ELSE 1
      END,
      spr."submittedAt" DESC
  `);

      return json({
        paymentRequests: result.rows,
      });
    }

    /* =====================================================
       UNKNOWN GET ACTION
    ===================================================== */

    return json(
      {
        error: "Unknown platform action.",

        availableActions: [
          "me",
          "dashboard",
          "plans",
          "tenants",
          "tenant",
          "bulk-data",
          "users",
          "subscriptions",
          "subscription-payment-requests",
        ],
      },
      400,
    );
  } catch (error) {
    console.error("PLATFORM GET ERROR:", error);

    return json(
      {
        error: error?.message || "Platform request failed.",
      },
      500,
    );
  }
}

/* =========================================================
   POST
========================================================= */

export async function POST(request) {
  try {
    await ensureSchema();

    const auth = await requirePlatformAdmin(request);

    if (!auth.ok) {
      return auth.response;
    }

    const body = await request.json();

    const action = body.action;

    const db = getDb();

    /* =====================================================
       CREATE PLATFORM ADMIN
    ===================================================== */

    if (action === "create-admin") {
      return json(
        {
          error:
            "Create platform admins through your secure user-management flow.",
        },
        400,
      );
    }

    /* =====================================================
       BULK DATA IMPORT
    ===================================================== */

    if (action === "bulk-data") {
      const { tenantId, categories = [], products = [] } = body || {};

      if (!tenantId) {
        return json(
          {
            error: "tenantId is required.",
          },
          400,
        );
      }

      const tenantResult = await db.query(
        `
          SELECT id, name, template
          FROM tenants
          WHERE id = $1
          LIMIT 1
        `,
        [tenantId],
      );

      if (!tenantResult.rows[0]) {
        return json(
          {
            error: "Tenant not found.",
          },
          404,
        );
      }

      const tenant = tenantResult.rows[0];

      const client = await db.connect();

      try {
        await client.query("BEGIN");

        const existingCategoriesResult = await client.query(
          `
            SELECT id, name, "orderIndex", icon
            FROM categories
            WHERE "tenantId" = $1
          `,
          [tenantId],
        );

        const existingCategories = existingCategoriesResult.rows;
        const categoryMap = new Map(
          existingCategories.map((category) => [
            normalizeName(category.name),
            category,
          ]),
        );

        const categoryCreates = [];
        const normalizedIncomingKeys = new Set();

        for (const category of Array.isArray(categories) ? categories : []) {
          const name = normalizeText(category?.name);

          if (!name) {
            continue;
          }

          const key = normalizeName(name);

          if (normalizedIncomingKeys.has(key)) {
            continue;
          }

          normalizedIncomingKeys.add(key);

          if (!categoryMap.has(key)) {
            const orderValue = parseOptionalNumber(category?.order ?? 0);
            const nextOrder = Number.isFinite(orderValue)
              ? orderValue
              : categoryCreates.length + existingCategories.length + 1;

            categoryCreates.push({
              id: crypto.randomUUID(),
              tenantId,
              name,
              orderIndex: Number.isFinite(nextOrder) ? nextOrder : 1,
              icon: normalizeText(category?.icon || ""),
            });

            categoryMap.set(key, {
              id: categoryCreates[categoryCreates.length - 1].id,
              name,
              tenantId,
            });
          }
        }

        for (const category of categoryCreates) {
          await client.query(
            `
              INSERT INTO categories (
                id,
                "tenantId",
                name,
                "orderIndex",
                icon
              )
              VALUES ($1, $2, $3, $4, $5)
            `,
            [
              category.id,
              category.tenantId,
              category.name,
              category.orderIndex,
              category.icon || null,
            ],
          );
        }

        const finalCategoriesResult = await client.query(
          `
            SELECT id, name, "orderIndex" AS "order", icon
            FROM categories
            WHERE "tenantId" = $1
          `,
          [tenantId],
        );

        const finalCategoryMap = new Map(
          finalCategoriesResult.rows.map((category) => [
            normalizeName(category.name),
            category,
          ]),
        );

        const validProducts = [];
        const skippedProducts = [];

        const existingProductKeys = new Set(
          (
            await client.query(
              `
                SELECT LOWER(TRIM(name)) AS key, "categoryId"
                FROM products
                WHERE "tenantId" = $1
              `,
              [tenantId],
            )
          ).rows.map((row) => `${row.categoryid || ""}|${row.key}`),
        );

        for (const product of Array.isArray(products) ? products : []) {
          const productCategory = normalizeText(product?.category);
          const productName = normalizeText(product?.name);
          const productPrice = parseOptionalNumber(product?.price);

          if (!productCategory) {
            skippedProducts.push({
              row: product?.row ?? null,
              product,
              reason: "Category is required.",
            });
            continue;
          }

          if (!productName) {
            skippedProducts.push({
              row: product?.row ?? null,
              product,
              reason: "Product name is required.",
            });
            continue;
          }

          if (productPrice === null || !Number.isFinite(productPrice)) {
            skippedProducts.push({
              row: product?.row ?? null,
              product,
              reason: "Price must be numeric.",
            });
            continue;
          }

          const categoryRecord = finalCategoryMap.get(
            normalizeName(productCategory),
          );

          if (!categoryRecord) {
            skippedProducts.push({
              row: product?.row ?? null,
              product,
              reason:
                "Category not found in the selected tenant or uploaded sheet.",
            });
            continue;
          }

          const discountPrice = parseOptionalNumber(product?.discountPrice);

          if (
            discountPrice !== null &&
            (!Number.isFinite(discountPrice) || discountPrice > productPrice)
          ) {
            skippedProducts.push({
              row: product?.row ?? null,
              product,
              reason: "Discount price cannot be greater than price.",
            });
            continue;
          }

          const dietValue = parseDiet(product?.diet, tenant.template);

          if (
            product?.diet !== undefined &&
            product?.diet !== null &&
            product?.diet !== "" &&
            !dietValue
          ) {
            skippedProducts.push({
              row: product?.row ?? null,
              product,
              reason: isServiceTemplate(tenant.template)
                ? "Gender must be one of: men, women or unisex."
                : "Diet must be one of: veg or nonveg.",
            });
            continue;
          }

          const available = parseBooleanField(product?.available);

          if (
            product?.available !== undefined &&
            product?.available !== null &&
            product?.available !== "" &&
            available === null
          ) {
            skippedProducts.push({
              row: product?.row ?? null,
              product,
              reason: "Available must be true or false.",
            });
            continue;
          }

          const productKey = `${categoryRecord.id}|${normalizeName(productName)}`;

          if (existingProductKeys.has(productKey)) {
            skippedProducts.push({
              row: product?.row ?? null,
              product,
              reason: "Existing product skipped.",
            });
            continue;
          }

          validProducts.push({
            id: crypto.randomUUID(),
            tenantId,
            categoryId: categoryRecord.id,
            name: productName,
            description: normalizeText(product?.description || ""),
            price: productPrice,
            discountPrice: discountPrice ?? null,
            badges: parseBadges(product?.badges || []),
            available: available ?? true,
            diet: normalizeProductType(dietValue, tenant.template),
          });

          existingProductKeys.add(productKey);
        }

        for (const product of validProducts) {
          await client.query(
            `
              INSERT INTO products (
                id,
                "tenantId",
                "categoryId",
                name,
                description,
                images,
                price,
                "discountPrice",
                rating,
                badges,
                available,
                diet,
                "allowCakeMessage",
                variants,
                addons
              )
              VALUES (
                $1, $2, $3, $4, $5, '[]'::jsonb, $6, $7, NULL, $8::jsonb, $9, $10, false, '[]'::jsonb, '[]'::jsonb
              )
            `,
            [
              product.id,
              product.tenantId,
              product.categoryId,
              product.name,
              product.description,
              product.price,
              product.discountPrice,
              JSON.stringify(product.badges || []),
              product.available,
              product.diet,
            ],
          );
        }

        await client.query("COMMIT");

        return json({
          success: true,
          summary: {
            categoriesCreated: categoryCreates.length,
            categoriesExisting: existingCategories.length,
            productsCreated: validProducts.length,
            productsSkipped: skippedProducts.length,
            errors: skippedProducts.length,
          },
          skipped: skippedProducts,
        });
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    }

    /* =====================================================
       CREATE FREE SUBSCRIPTION
    ===================================================== */

    if (action === "create-free-subscription") {
      const { tenantId } = body;

      if (!tenantId) {
        return json(
          {
            error: "tenantId is required.",
          },
          400,
        );
      }

      const tenantResult = await db.query(
        `
            SELECT id
            FROM tenants
            WHERE id = $1
            LIMIT 1
          `,
        [tenantId],
      );

      if (!tenantResult.rows[0]) {
        return json(
          {
            error: "Tenant not found.",
          },
          404,
        );
      }

      const subscription = await createFreeSubscription(tenantId);

      return json({
        success: true,
        subscription,
      });
    }

    /* =====================================================
       CREATE SUBSCRIPTION PLAN
    ===================================================== */

    if (action === "create-plan") {
      const { name, slug, price, durationDays, description, features, active } =
        body;

      if (!name || !String(name).trim()) {
        return json(
          {
            error: "Plan name is required.",
          },
          400,
        );
      }

      if (!slug || !String(slug).trim()) {
        return json(
          {
            error: "Plan slug is required.",
          },
          400,
        );
      }

      const cleanName = String(name).trim();

      const cleanSlug = String(slug).trim().toLowerCase();

      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug)) {
        return json(
          {
            error:
              "Slug can contain lowercase letters, numbers and hyphens only.",
          },
          400,
        );
      }

      const existing = await db.query(
        `
            SELECT id
            FROM subscription_plans
            WHERE slug = $1
            LIMIT 1
          `,
        [cleanSlug],
      );

      if (existing.rows[0]) {
        return json(
          {
            error: "A subscription plan with this slug already exists.",
          },
          400,
        );
      }

      const numericPrice = Number(price ?? 0);

      const numericDuration = Number(durationDays ?? 0);

      if (!Number.isFinite(numericPrice) || numericPrice < 0) {
        return json(
          {
            error: "Invalid plan price.",
          },
          400,
        );
      }

      if (!Number.isInteger(numericDuration) || numericDuration < 0) {
        return json(
          {
            error: "Invalid duration.",
          },
          400,
        );
      }

      const planId = crypto.randomUUID();

      const result = await db.query(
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
              $1,
              $2,
              $3,
              $4,
              $5,
              $6,
              $7::jsonb,
              $8,
              NOW()::text
            )

            RETURNING
              id,
              name,
              slug,
              price,
              "durationDays",
              description,
              features,
              active,
              "createdAt"
          `,
        [
          planId,
          cleanName,
          cleanSlug,
          numericPrice,
          numericDuration,
          description ? String(description).trim() : null,

          JSON.stringify(Array.isArray(features) ? features : []),

          active !== false,
        ],
      );

      return json(
        {
          success: true,
          plan: result.rows[0],
        },
        201,
      );
    }

    if (action === "create-referral-code") {
      const {
        code,
        discountType = "percent",
        discountValue,
        maxUses,
        expiresAt,
        active = true,
      } = body;
      const normalizedCode = String(code || "")
        .trim()
        .toUpperCase();
      const numericValue = Number(discountValue);
      const numericMaxUses =
        maxUses === "" || maxUses === null || maxUses === undefined
          ? null
          : Number(maxUses);

      if (!/^[A-Z0-9_-]{3,40}$/.test(normalizedCode)) {
        return json(
          { error: "Code must be 3-40 letters, numbers, _ or -." },
          400,
        );
      }

      if (!["percent", "fixed"].includes(discountType)) {
        return json({ error: "Discount type must be percent or fixed." }, 400);
      }

      if (
        !Number.isFinite(numericValue) ||
        numericValue <= 0 ||
        (discountType === "percent" && numericValue > 100)
      ) {
        return json({ error: "Invalid discount value." }, 400);
      }

      if (
        numericMaxUses !== null &&
        (!Number.isInteger(numericMaxUses) || numericMaxUses < 1)
      ) {
        return json(
          { error: "Max uses must be a positive whole number." },
          400,
        );
      }

      try {
        const result = await db.query(
          `
            INSERT INTO referral_codes (
              id, code, "discountType", "discountValue", "maxUses", active, "expiresAt", "createdAt"
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, NOW()::text)
            RETURNING *
          `,
          [
            crypto.randomUUID(),
            normalizedCode,
            discountType,
            numericValue,
            numericMaxUses,
            active !== false,
            expiresAt || null,
          ],
        );

        return json({ success: true, referralCode: result.rows[0] }, 201);
      } catch (error) {
        if (error?.code === "23505") {
          return json({ error: "Referral code already exists." }, 400);
        }

        throw error;
      }
    }

    if (action === "toggle-referral-code") {
      const result = await db.query(
        `
          UPDATE referral_codes
          SET active = $1
          WHERE id = $2
          RETURNING *
        `,
        [body.active === true, body.id],
      );

      if (!result.rows[0])
        return json({ error: "Referral code not found." }, 404);

      return json({ success: true, referralCode: result.rows[0] });
    }

    /* =====================================================
       UNKNOWN POST ACTION
    ===================================================== */

    return json(
      {
        error: "Unknown platform POST action.",

        availableActions: [
          "bulk-data",
          "create-free-subscription",
          "create-plan",
        ],
      },
      400,
    );
  } catch (error) {
    console.error("PLATFORM POST ERROR:", error);

    return json(
      {
        error: error?.message || "Platform request failed.",
      },
      500,
    );
  }
}

/* =========================================================
   PUT
========================================================= */

export async function PUT(request) {
  try {
    await ensureSchema();

    const auth = await requirePlatformAdmin(request);

    if (!auth.ok) {
      return auth.response;
    }

    const body = await request.json();

    const { tenantId, planId } = body;

    const url = new URL(request.url);

    const action = body.action || url.searchParams.get("action");

    const db = getDb();

    /* =====================================================
   REVIEW SUBSCRIPTION PAYMENT REQUEST
===================================================== */

    if (action === "review-subscription-payment-request") {
      const { paymentRequestId, status, rejectionReason } = body;

      if (!paymentRequestId) {
        return json(
          {
            error: "paymentRequestId is required.",
          },
          400,
        );
      }

      if (!isValidUUID(paymentRequestId)) {
        return json(
          {
            error: "Invalid payment request ID.",
          },
          400,
        );
      }

      const allowedStatuses = ["approved", "rejected"];

      if (!allowedStatuses.includes(status)) {
        return json(
          {
            error: "Status must be approved or rejected.",
          },
          400,
        );
      }

      if (status === "rejected" && !String(rejectionReason || "").trim()) {
        return json(
          {
            error: "Rejection reason is required.",
          },
          400,
        );
      }

      const requestResult = await db.query(
        `
      SELECT
        spr.*,
        p.name AS "planName",
        p.slug AS "planSlug",
        p.price AS "planPrice",
        p."durationDays" AS "durationDays"
      FROM subscription_payment_requests spr

      INNER JOIN subscription_plans p
        ON p.id = spr."planId"

      WHERE spr.id = $1

      LIMIT 1
    `,
        [paymentRequestId],
      );

      const paymentRequest = requestResult.rows[0];

      if (!paymentRequest) {
        return json(
          {
            error: "Payment request not found.",
          },
          404,
        );
      }

      if (paymentRequest.status !== "pending") {
        return json(
          {
            error: `This payment request has already been ${paymentRequest.status}.`,
          },
          400,
        );
      }

      /*
       * Reject payment request.
       */
      if (status === "rejected") {
        const result = await db.query(
          `
        UPDATE subscription_payment_requests

        SET
          status = 'rejected',
          notes = $1,
          "updatedAt" = NOW()::text

        WHERE id = $2

        RETURNING *
      `,
          [String(rejectionReason).trim(), paymentRequestId],
        );

        return json({
          success: true,
          message: "Payment request rejected.",
          paymentRequest: result.rows[0],
        });
      }

      /*
       * Approve payment request.
       *
       * Create the actual subscription only after
       * the payment request has been successfully approved.
       */

      const startedAt = new Date();

      let expiresAt = null;

      if (
        Number(paymentRequest.planPrice) > 0 &&
        Number(paymentRequest.durationDays) > 0
      ) {
        expiresAt = new Date(startedAt);

        expiresAt.setDate(
          expiresAt.getDate() + Number(paymentRequest.durationDays),
        );
      }

      const subscriptionId = crypto.randomUUID();

      const client = await db.connect();

      try {
        await client.query("BEGIN");

        /*
         * Lock payment request so two admins cannot
         * approve it simultaneously.
         */
        const lockedResult = await client.query(
          `
        SELECT *
        FROM subscription_payment_requests

        WHERE id = $1

        FOR UPDATE
      `,
          [paymentRequestId],
        );

        const lockedRequest = lockedResult.rows[0];

        if (!lockedRequest) {
          throw new Error("Payment request not found.");
        }

        if (lockedRequest.status !== "pending") {
          throw new Error(
            `Payment request has already been ${lockedRequest.status}.`,
          );
        }

        /*
         * Expire the current active subscription.
         */
        await client.query(
          `
        UPDATE subscriptions

        SET status = 'replaced'

        WHERE "tenantId" = $1
          AND status = 'active'
      `,
          [paymentRequest.tenantId],
        );

        /*
         * Create approved subscription.
         */
        const subscriptionResult = await client.query(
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

        RETURNING *
      `,
          [
            subscriptionId,
            paymentRequest.tenantId,
            paymentRequest.planId,
            Number(paymentRequest.amount || paymentRequest.planPrice || 0),
            startedAt.toISOString(),
            expiresAt ? expiresAt.toISOString() : null,
          ],
        );

        /*
         * Update tenant's current subscription.
         */
        await client.query(
          `
        UPDATE tenants

        SET "subscriptionId" = $1

        WHERE id = $2
      `,
          [subscriptionId, paymentRequest.tenantId],
        );

        /*
         * Mark payment request approved.
         */
        const paymentResult = await client.query(
          `
        UPDATE subscription_payment_requests

        SET
          status = 'approved',
          "updatedAt" = NOW()::text

        WHERE id = $1

        RETURNING *
      `,
          [paymentRequestId],
        );

        await client.query("COMMIT");

        return json({
          success: true,
          message: "Payment approved and subscription activated.",
          paymentRequest: paymentResult.rows[0],
          subscription: subscriptionResult.rows[0],
        });
      } catch (error) {
        await client.query("ROLLBACK");

        throw error;
      } finally {
        client.release();
      }
    }

    /* =====================================================
   APPROVE SUBSCRIPTION PAYMENT REQUEST
===================================================== */

    if (action === "approve-subscription-payment-request") {
      const paymentRequestId = body.paymentRequestId || body.requestId;

      if (!paymentRequestId) {
        return json(
          {
            error: "paymentRequestId is required.",
          },
          400,
        );
      }

      /*
       * Get payment request.
       */
      const requestResult = await db.query(
        `
      SELECT
        spr.id,
        spr."tenantId",
        spr."planId",
        spr.amount,
        spr."referralCode",
        spr."discountAmount",
        spr.status,
        spr."upiTransactionId",
        spr."paymentScreenshot",
        spr."submittedAt",

        t.name AS "tenantName",

        p.name AS "planName",
        p.slug AS "planSlug",
        p.price AS "planPrice",
        p."durationDays" AS "durationDays",
        p.active AS "planActive"

      FROM subscription_payment_requests spr

      INNER JOIN tenants t
        ON t.id = spr."tenantId"

      INNER JOIN subscription_plans p
        ON p.id = spr."planId"

      WHERE spr.id = $1

      LIMIT 1
    `,
        [paymentRequestId],
      );

      const paymentRequest = requestResult.rows[0];

      if (!paymentRequest) {
        return json(
          {
            error: "Payment request not found.",
          },
          404,
        );
      }

      /*
       * Only pending requests can be approved.
       */
      if (String(paymentRequest.status || "").toLowerCase() !== "pending") {
        return json(
          {
            error:
              `This payment request has already been ` +
              `${paymentRequest.status}.`,
          },
          400,
        );
      }

      /*
       * Make sure plan is active.
       */
      if (!paymentRequest.planActive) {
        return json(
          {
            error: "The selected subscription plan is inactive.",
          },
          400,
        );
      }

      /*
       * Validate amount.
       *
       * Payment request amount should match the plan price after the
       * referral discount captured when the request was submitted.
       */
      const requestAmount = Number(paymentRequest.amount || 0);
      const planPrice = Number(paymentRequest.planPrice || 0);
      const discountAmount = Number(paymentRequest.discountAmount || 0);
      const expectedAmount = Math.max(
        0,
        Math.round((planPrice - discountAmount) * 100) / 100,
      );

      if (
        Number.isFinite(planPrice) &&
        Number.isFinite(requestAmount) &&
        requestAmount !== expectedAmount
      ) {
        return json(
          {
            error:
              `Payment amount mismatch. ` +
              `Request: ₹${requestAmount}. ` +
              `Plan: ₹${expectedAmount}.`,
          },
          400,
        );
      }

      /*
       * Prevent duplicate active subscriptions.
       */
      const existingSubscriptionResult = await db.query(
        `
      SELECT
        id,
        status
      FROM subscriptions
      WHERE "tenantId" = $1
        AND status = 'active'
      ORDER BY "createdAt" DESC
      LIMIT 1
    `,
        [paymentRequest.tenantId],
      );

      if (existingSubscriptionResult.rows[0]) {
        return json(
          {
            error: "This business already has an active subscription.",
          },
          400,
        );
      }

      /*
       * Create subscription.
       */
      const subscriptionId = crypto.randomUUID();

      const startedAt = new Date();

      let expiresAt = null;

      if (Number(paymentRequest.durationDays) > 0) {
        expiresAt = new Date(startedAt);

        expiresAt.setDate(
          expiresAt.getDate() + Number(paymentRequest.durationDays),
        );
      }

      const startedAtText = startedAt.toISOString();

      const expiresAtText = expiresAt ? expiresAt.toISOString() : null;

      /*
       * Create subscription.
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
          paymentRequest.tenantId,
          paymentRequest.planId,
          requestAmount,
          startedAtText,
          expiresAtText,
        ],
      );

      /*
       * Update tenant's current subscription.
       */
      await db.query(
        `
      UPDATE tenants
      SET "subscriptionId" = $1
      WHERE id = $2
    `,
        [subscriptionId, paymentRequest.tenantId],
      );

      /*
       * Mark payment request approved.
       */
      await db.query(
        `
      UPDATE subscription_payment_requests

      SET
        status = 'approved',
        "reviewedAt" = NOW()::text,
        "reviewedBy" = $1

      WHERE id = $2
    `,
        [auth.user.id, paymentRequestId],
      );

      /*
       * Return newly created subscription.
       */
      const subscriptionResult = await db.query(
        `
      SELECT
        s.id,
        s."tenantId",
        s."planId",
        s.status,
        s.amount,
        s."startedAt",
        s."expiresAt",
        s."autoRenew",
        s."createdAt",

        t.name AS "tenantName",
        t.slug AS "tenantSlug",

        p.name AS "planName",
        p.slug AS "planSlug",
        p.price AS "planPrice"

      FROM subscriptions s

      INNER JOIN tenants t
        ON t.id = s."tenantId"

      INNER JOIN subscription_plans p
        ON p.id = s."planId"

      WHERE s.id = $1

      LIMIT 1
    `,
        [subscriptionId],
      );

      return json({
        success: true,

        message: "Payment approved and subscription activated.",

        paymentRequestId,

        subscription: subscriptionResult.rows[0] || null,
      });
    }

    /* =====================================================
   REJECT SUBSCRIPTION PAYMENT REQUEST
===================================================== */

    if (action === "reject-subscription-payment-request") {
      const paymentRequestId = body.paymentRequestId || body.requestId;

      if (!paymentRequestId) {
        return json(
          {
            error: "paymentRequestId is required.",
          },
          400,
        );
      }

      /*
       * Verify request exists.
       */
      const requestResult = await db.query(
        `
      SELECT
        id,
        "tenantId",
        "planId",
        amount,
        status,
        "upiTransactionId"
      FROM subscription_payment_requests
      WHERE id = $1
      LIMIT 1
    `,
        [paymentRequestId],
      );

      const paymentRequest = requestResult.rows[0];

      if (!paymentRequest) {
        return json(
          {
            error: "Payment request not found.",
          },
          404,
        );
      }

      /*
       * Only pending requests can be rejected.
       */
      if (String(paymentRequest.status || "").toLowerCase() !== "pending") {
        return json(
          {
            error:
              `This payment request has already been ` +
              `${paymentRequest.status}.`,
          },
          400,
        );
      }

      /*
       * Reject payment request.
       */
      const result = await db.query(
        `
      UPDATE subscription_payment_requests

      SET
        status = 'rejected',
        "reviewedAt" = NOW()::text,
        "reviewedBy" = $1

      WHERE id = $2
        AND status = 'pending'

      RETURNING
        id,
        "tenantId",
        "planId",
        amount,
        "upiTransactionId",
        status,
        "submittedAt",
        "reviewedAt",
        "reviewedBy"
    `,
        [auth.user.id, paymentRequestId],
      );

      if (!result.rows[0]) {
        return json(
          {
            error:
              "Payment request could not be rejected. It may have already been reviewed.",
          },
          409,
        );
      }

      return json({
        success: true,

        message: "Payment request rejected.",

        paymentRequest: result.rows[0],
      });
    }

    /* =====================================================
       CHANGE SUBSCRIPTION
    ===================================================== */

    if (action === "change-subscription") {
      if (!tenantId) {
        return json(
          {
            error: "tenantId is required.",
          },
          400,
        );
      }

      if (!planId) {
        return json(
          {
            error: "planId is required.",
          },
          400,
        );
      }

      if (!isValidUUID(planId)) {
        return json(
          {
            error: "Invalid subscription plan ID.",
          },
          400,
        );
      }

      const tenantResult = await db.query(
        `
            SELECT id
            FROM tenants
            WHERE id = $1
            LIMIT 1
          `,
        [tenantId],
      );

      if (!tenantResult.rows[0]) {
        return json(
          {
            error: "Tenant not found.",
          },
          404,
        );
      }

      const subscription = await changeTenantSubscription(tenantId, planId);

      return json({
        success: true,
        subscription,
      });
    }

    /* =====================================================
       UPDATE USER ROLE
    ===================================================== */

    if (action === "update-user-role") {
      const { userId, role } = body;

      if (!userId || !role) {
        return json(
          {
            error: "userId and role are required.",
          },
          400,
        );
      }

      const allowedRoles = ["owner", "admin"];

      if (!allowedRoles.includes(role)) {
        return json(
          {
            error: "Invalid role.",
          },
          400,
        );
      }

      /*
       * Platform admin.
       */
      if (role === "admin") {
        await db.query(
          `
            UPDATE users
            SET
              role = 'admin',
              "tenantId" = NULL
            WHERE id = $1
          `,
          [userId],
        );
      } else {
        /*
         * Owner must belong to tenant.
         */
        if (!tenantId) {
          return json(
            {
              error: "tenantId is required when assigning owner role.",
            },
            400,
          );
        }

        await db.query(
          `
            UPDATE users
            SET
              role = 'owner',
              "tenantId" = $1
            WHERE id = $2
          `,
          [tenantId, userId],
        );
      }

      const result = await db.query(
        `
            SELECT
              id,
              email,
              name,
              role,
              phone,
              "tenantId"
            FROM users
            WHERE id = $1
            LIMIT 1
          `,
        [userId],
      );

      return json({
        success: true,
        user: result.rows[0] || null,
      });
    }

    /* =====================================================
       UPDATE TENANT
    ===================================================== */

    if (action === "update-tenant") {
      if (!tenantId) {
        return json(
          {
            error: "tenantId is required.",
          },
          400,
        );
      }

      const allowedFields = [
        "name",
        "tagline",
        "email",
        "phone",
        "address",
        "template",
      ];

      const updates = [];
      const values = [];

      let index = 1;

      for (const field of allowedFields) {
        if (body[field] !== undefined) {
          updates.push(`"${field}" = $${index}`);

          values.push(body[field]);

          index++;
        }
      }

      if (updates.length === 0) {
        return json(
          {
            error: "No fields to update.",
          },
          400,
        );
      }

      values.push(tenantId);

      const result = await db.query(
        `
            UPDATE tenants

            SET ${updates.join(", ")}

            WHERE id = $${index}

            RETURNING *
          `,
        values,
      );

      if (!result.rows[0]) {
        return json(
          {
            error: "Tenant not found.",
          },
          404,
        );
      }

      return json({
        success: true,
        tenant: result.rows[0],
      });
    }

    /* =====================================================
       UPDATE PLAN
    ===================================================== */

    if (action === "update-plan") {
      const {
        planId,
        name,
        slug,
        price,
        durationDays,
        description,
        features,
        active,
      } = body;

      if (!planId) {
        return json(
          {
            error: "planId is required.",
          },
          400,
        );
      }

      if (!isValidUUID(planId)) {
        return json(
          {
            error: "Invalid subscription plan ID.",
          },
          400,
        );
      }

      const existingResult = await db.query(
        `
            SELECT *
            FROM subscription_plans
            WHERE id = $1
            LIMIT 1
          `,
        [planId],
      );

      const existingPlan = existingResult.rows[0];

      if (!existingPlan) {
        return json(
          {
            error: "Plan not found.",
          },
          404,
        );
      }

      /*
       * Free plan is protected by slug.
       */
      if (existingPlan.slug === "free") {
        if (
          slug !== undefined &&
          String(slug).trim().toLowerCase() !== "free"
        ) {
          return json(
            {
              error: "The Free plan slug cannot be changed.",
            },
            400,
          );
        }

        if (price !== undefined && Number(price) !== 0) {
          return json(
            {
              error: "The Free plan price must remain 0.",
            },
            400,
          );
        }

        if (active === false) {
          return json(
            {
              error: "The Free plan cannot be deactivated.",
            },
            400,
          );
        }
      }

      if (slug !== undefined) {
        const cleanSlug = String(slug).trim().toLowerCase();

        const validSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

        if (!validSlug.test(cleanSlug)) {
          return json(
            {
              error:
                "Slug can contain lowercase letters, numbers and hyphens only.",
            },
            400,
          );
        }

        const duplicate = await db.query(
          `
              SELECT id
              FROM subscription_plans
              WHERE slug = $1
                AND id <> $2
              LIMIT 1
            `,
          [cleanSlug, planId],
        );

        if (duplicate.rows[0]) {
          return json(
            {
              error: "Another plan already uses this slug.",
            },
            400,
          );
        }
      }

      if (
        price !== undefined &&
        (!Number.isFinite(Number(price)) || Number(price) < 0)
      ) {
        return json(
          {
            error: "Price cannot be negative.",
          },
          400,
        );
      }

      if (
        durationDays !== undefined &&
        (!Number.isInteger(Number(durationDays)) || Number(durationDays) < 0)
      ) {
        return json(
          {
            error: "Duration must be a valid number of days.",
          },
          400,
        );
      }

      const result = await db.query(
        `
            UPDATE subscription_plans

            SET
              name =
                COALESCE(
                  $1,
                  name
                ),

              slug =
                COALESCE(
                  $2,
                  slug
                ),

              price =
                COALESCE(
                  $3,
                  price
                ),

              "durationDays" =
                COALESCE(
                  $4,
                  "durationDays"
                ),

              description =
                COALESCE(
                  $5,
                  description
                ),

              features =
                COALESCE(
                  $6::jsonb,
                  features
                ),

              active =
                COALESCE(
                  $7,
                  active
                )

            WHERE id = $8

            RETURNING
              id,
              name,
              slug,
              price,
              "durationDays",
              description,
              features,
              active,
              "createdAt"
          `,
        [
          name !== undefined ? String(name).trim() : null,

          slug !== undefined ? String(slug).trim().toLowerCase() : null,

          price !== undefined ? Number(price) : null,

          durationDays !== undefined ? Number(durationDays) : null,

          description !== undefined ? String(description).trim() : null,

          features !== undefined
            ? JSON.stringify(Array.isArray(features) ? features : [])
            : null,

          active !== undefined ? Boolean(active) : null,

          planId,
        ],
      );

      return json({
        success: true,
        plan: result.rows[0],
      });
    }

    /* =====================================================
       UNKNOWN PUT ACTION
    ===================================================== */

    return json(
      {
        error: "Unknown platform PUT action.",

        availableActions: [
          "approve-subscription-payment-request",
          "reject-subscription-payment-request",
          "change-subscription",
          "update-user-role",
          "update-tenant",
          "update-plan",
        ],
      },
      400,
    );
  } catch (error) {
    console.error("PLATFORM PUT ERROR:", error);

    return json(
      {
        error: error?.message || "Platform update failed.",
      },
      500,
    );
  }
}

/* =========================================================
   DELETE
========================================================= */

export async function DELETE(request) {
  try {
    await ensureSchema();

    const auth = await requirePlatformAdmin(request);

    if (!auth.ok) {
      return auth.response;
    }

    const body = await request.json();

    const { action, userId, tenantId, planId } = body;

    const db = getDb();

    /* =====================================================
       DELETE USER
    ===================================================== */

    if (action === "delete-user") {
      if (!userId) {
        return json(
          {
            error: "userId is required.",
          },
          400,
        );
      }

      if (userId === auth.user.id) {
        return json(
          {
            error: "You cannot delete your own platform admin account.",
          },
          400,
        );
      }

      const result = await db.query(
        `
            DELETE FROM users
            WHERE id = $1

            RETURNING
              id,
              email,
              name,
              role,
              phone,
              "tenantId"
          `,
        [userId],
      );

      if (!result.rows[0]) {
        return json(
          {
            error: "User not found.",
          },
          404,
        );
      }

      return json({
        success: true,
        user: result.rows[0],
      });
    }

    /* =====================================================
       DELETE TENANT
    ===================================================== */

    if (action === "delete-tenant") {
      if (!tenantId) {
        return json(
          {
            error: "tenantId is required.",
          },
          400,
        );
      }

      const result = await db.query(
        `
            DELETE FROM tenants
            WHERE id = $1

            RETURNING
              id,
              slug,
              name
          `,
        [tenantId],
      );

      if (!result.rows[0]) {
        return json(
          {
            error: "Tenant not found.",
          },
          404,
        );
      }

      return json({
        success: true,
        tenant: result.rows[0],
      });
    }

    /* =====================================================
       DELETE SUBSCRIPTION PLAN
    ===================================================== */

    if (action === "delete-plan") {
      if (!planId) {
        return json(
          {
            error: "planId is required.",
          },
          400,
        );
      }

      if (!isValidUUID(planId)) {
        return json(
          {
            error: "Invalid subscription plan ID.",
          },
          400,
        );
      }

      const planResult = await db.query(
        `
            SELECT
              id,
              name,
              slug
            FROM subscription_plans
            WHERE id = $1
            LIMIT 1
          `,
        [planId],
      );

      const plan = planResult.rows[0];

      if (!plan) {
        return json(
          {
            error: "Plan not found.",
          },
          404,
        );
      }

      if (plan.slug === "free") {
        return json(
          {
            error: "The Free plan cannot be deleted.",
          },
          400,
        );
      }

      const usageResult = await db.query(
        `
            SELECT
              COUNT(*)::integer AS count

            FROM subscriptions

            WHERE "planId" = $1
          `,
        [planId],
      );

      const usageCount = Number(usageResult.rows[0].count || 0);

      const paymentUsageResult = await db.query(
        `
            SELECT
              COUNT(*)::integer AS count

            FROM subscription_payment_requests

            WHERE "planId" = $1
          `,
        [planId],
      );

      const paymentUsageCount = Number(paymentUsageResult.rows[0].count || 0);

      if (usageCount > 0 || paymentUsageCount > 0) {
        return json(
          {
            error:
              `Cannot delete "${plan.name}". ` +
              `${usageCount} subscription record(s) and ` +
              `${paymentUsageCount} payment request(s) use this plan. ` +
              `Deactivate the plan instead.`,
          },
          400,
        );
      }

      const result = await db.query(
        `
            DELETE FROM subscription_plans
            WHERE id = $1

            RETURNING
              id,
              name,
              slug
          `,
        [planId],
      );

      if (!result.rows[0]) {
        return json(
          {
            error: "Plan not found.",
          },
          404,
        );
      }

      return json({
        success: true,
        plan: result.rows[0],
      });
    }

    /* =====================================================
       UNKNOWN DELETE ACTION
    ===================================================== */

    return json(
      {
        error: "Unknown platform DELETE action.",

        availableActions: ["delete-user", "delete-tenant", "delete-plan"],
      },
      400,
    );
  } catch (error) {
    console.error("PLATFORM DELETE ERROR:", error);

    return json(
      {
        error: error?.message || "Platform delete failed.",
      },
      500,
    );
  }
}
