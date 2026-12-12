import { NextResponse } from "next/server";
import crypto from "crypto";

import { getDb, ensureSchema } from "@/lib/mongodb";
import { isPlatformToken, verifyToken } from "@/lib/auth";
import {
  getPlatformSessionToken,
  isPlatformSessionActive,
} from "@/lib/platform-session.mjs";
import { normalizePhone } from "@/lib/phone";
import {
  getWhatsappMessagingConfig,
  isWhatsappMessagingConfigured,
  buildWhatsappTemplateParts,
  sendWhatsappTemplate,
  recordWhatsappMessage,
  updateWhatsappMessageStatus,
  listWhatsappMessageHistory,
  WHATSAPP_MESSAGE_STATUSES,
} from "@/lib/whatsapp-messaging";
import { normalizeProductValue } from "@/lib/product-types";
import { backfillProductSlugs, migrateProductSlugs } from "@/lib/product-slug";
import { resolveProductLabel } from "@/lib/storefront-settings";
import { requirePlatformAdmin as requirePlatformAdminUser } from "@/lib/platformAuth";
import { getPlatformActionPermissions } from "@/lib/platform-action-permissions.mjs";
import {
  getPlatformFeatureCatalog,
  getFeatureRecord,
  updateFeature,
  setFeatureAvailability,
  grantFeature,
  revokeFeature,
} from "@/lib/features";
import {
  setTenantAccess,
  TENANT_STATUSES,
  DEFAULT_SUSPENSION_REASON,
} from "@/lib/tenant-access";
import {
  logPlatformAction,
  getPlatformAuditLog,
  PLATFORM_AUDIT_ACTIONS,
  PLATFORM_AUDIT_ACTION_LABELS,
} from "@/lib/platform-audit";
import {
  getTrafficSummary,
  getTrafficVisitors,
  getTrafficVisitorViews,
  getTenantActivitySearch,
  getTenantActivityTimeline,
  getRecentActivity,
  getTenantActivityExport,
} from "@/lib/platform-analytics";
import {
  getFeatureRequests,
  countPendingFeatureRequests,
  approveFeatureRequest,
  rejectFeatureRequest,
} from "@/lib/feature-payments";
import {
  getFollowupQueue,
  getFollowupDetail,
  addFollowupNote,
} from "@/lib/platform-followups";
import { BASE_FEATURE_KEY, STOREFRONT_PRO_KEY } from "@/lib/modules";
import {
  listPartnerAccounts,
  listPartnerTeamsWithReferrals,
  registerPartner,
  getPartnerAccountById,
  findTenantForOwnerPhone,
  approvePartnerAccount,
  rejectPartnerAccount,
  setPartnerAccountStatus,
  getPartnerSettings,
  updatePartnerSettings,
} from "@/lib/partners";
import {
  listAllCommissions,
  reverseCommissionsForPayment,
  calculateCommissionsForPayment,
} from "@/lib/partner-commission";
import {
  createPayoutBatch,
  approvePayout,
  markPayoutPaid,
  rejectPayout,
  listPayouts,
  getPayoutCommissions,
} from "@/lib/partner-payouts";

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

/**
 * Check if a tenant has Storefront Pro.
 *
 * Legacy tenants who paid before Storefront Pro existed as a formal
 * feature have no activation row in feature_activations yet, but the
 * plan promises them Pro. This function checks whether they should
 * receive a materialized activation row.
 */
async function tenantHasStorefrontPro(tenantId) {
  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT "featureKey", status
      FROM feature_activations
      WHERE "tenantId" = $1
        AND "featureKey" = $2
    `,
    [tenantId, STOREFRONT_PRO_KEY],
  );

  return rows.length > 0;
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

/*
 * Validate a product type cell against the store's resolved label kind:
 * gender stores accept men/women/unisex, diet stores veg/nonveg (the
 * "non-veg" spelling from exports is folded in).
 */
function parseDiet(value, kind) {
  const normalized = normalizeText(value).toLowerCase();

  if (!normalized) {
    return null;
  }

  if (kind === "gender") {
    return ["men", "women", "unisex"].includes(normalized) ? normalized : null;
  }

  if (normalized === "non-veg") return "nonveg";

  return ["veg", "nonveg"].includes(normalized) ? normalized : null;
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
    const token = getPlatformSessionToken(request);

    if (!token) {
      console.error("PLATFORM AUTH: Token not found");
      return null;
    }

    const payload = verifyToken(token);

    if (!payload?.userId || !isPlatformToken(payload)) {
      console.error("PLATFORM AUTH: Invalid token payload");
      return null;
    }

    const db = getDb();
    if (!(await isPlatformSessionActive(db, payload))) {
      console.error("PLATFORM AUTH: Session revoked or missing");
      return null;
    }

    const result = await db.query(
      `
        SELECT
          id,
          "tenantId",
          email,
          name,
          phone,
          role,
          "platformPermissions",
          "isActive"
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

  const result = requirePlatformAdminUser(user);

  if (!result.ok) {
    return {
      ok: false,
      response: json({ error: result.error }, result.status),
    };
  }

  return {
    ok: true,
    user: result.user,
  };
}

function authorizePlatformAction(user, action) {
  const permissions = getPlatformActionPermissions(action);

  if (permissions === undefined) {
    return json(
      { error: "Platform action is not configured for access control." },
      403,
    );
  }

  const authorization = requirePlatformAdminUser(user, permissions);

  return authorization.ok
    ? null
    : json({ error: authorization.error }, authorization.status);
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
    const permissionError = authorizePlatformAction(auth.user, action);

    if (permissionError) {
      return permissionError;
    }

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
        suspendedResult,
        activeFeaturesResult,
        expiredFeaturesResult,
        featureRevenueResult,
        featureMrrResult,
      ] = await Promise.all([
        db.query(`
          SELECT COUNT(*)::integer AS count
          FROM tenants
        `),

        db.query(`
          SELECT COUNT(*)::integer AS count
          FROM users
        `),

        /* Access control */
        db.query(`
          SELECT COUNT(*)::integer AS count
          FROM tenants
          WHERE status = 'suspended'
        `),

        /* Features marketplace */
        db.query(`
          SELECT COUNT(DISTINCT "tenantId")::integer AS count
          FROM feature_activations
          WHERE status = 'active'
            AND amount > 0
        `),

        db.query(`
          SELECT COUNT(DISTINCT "tenantId")::integer AS count
          FROM feature_activations
          WHERE status = 'expired'
             OR ("expiresAt" IS NOT NULL AND "expiresAt"::timestamptz <= NOW())
        `),

        db.query(`
          SELECT COALESCE(SUM(amount), 0)::double precision AS total
          FROM feature_activations
          WHERE status = 'active'
            AND amount > 0
        `),

        /*
         * Annualised run-rate of the feature marketplace: what every
         * active paid activation is worth over its remaining window.
         */
        db.query(`
          SELECT
            COALESCE(SUM(annual), 0)::double precision AS total
          FROM (
            SELECT
              f."yearlyPrice"
                * (
                  CASE
                    WHEN fa."expiresAt" IS NULL THEN 1
                    ELSE GREATEST(
                      0,
                      EXTRACT(
                        DAY FROM (fa."expiresAt"::timestamptz - NOW())
                      ) / 365.0
                    )
                  END
                ) AS annual
            FROM feature_activations fa

            INNER JOIN features f
              ON f.key = fa."featureKey"

            WHERE fa.status = 'active'
              AND f.status <> 'disabled'
          ) active_paid
        `),
      ]);

      return json({
        dashboard: {
          tenants: Number(tenantsResult.rows[0].count),

          users: Number(usersResult.rows[0].count),

          /* Access control */
          suspendedTenants: Number(suspendedResult.rows[0].count),

          /* Features marketplace */
          payingTenants: Number(activeFeaturesResult.rows[0].count),

          expiredFeatures: Number(expiredFeaturesResult.rows[0].count),

          featureRevenue: Number(featureRevenueResult.rows[0].total),

          featureMrr: Number(featureMrrResult.rows[0].total),

          /* Money submitted and waiting on a human decision */
          pendingFeatureRequests: await countPendingFeatureRequests(),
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

    /* =====================================================
       FEATURE CATALOG + PRICING

       The admin view of the Features marketplace: every feature
       with its price, global availability and how many tenants
       currently hold it. Powers /platform/features.
    ===================================================== */

    if (action === "features") {
      const catalog = await getPlatformFeatureCatalog();

      return json({
        features: catalog,
        baseFeatureKey: BASE_FEATURE_KEY,
        statuses: ["available", "hidden", "disabled"],
      });
    }

    /* =====================================================
       SINGLE TENANT'S FEATURES

       Per-tenant override grid inside the tenant modal - the same
       payload the tenant sees on its own Features page, but with
       hidden/disabled features included so an admin can see and
       revoke what the platform turned off.
    ===================================================== */

    if (action === "tenant-features") {
      const tenantId = url.searchParams.get("tenantId");

      if (!tenantId) {
        return json({ error: "tenantId is required." }, 400);
      }

      const { rows: tenantRows } = await db.query(
        `
          SELECT id, name, slug, status, "suspensionReason"
          FROM tenants
          WHERE id = $1
          LIMIT 1
        `,
        [tenantId],
      );

      if (!tenantRows[0]) {
        return json({ error: "Tenant not found." }, 404);
      }

      const catalog = await getPlatformFeatureCatalog();

      /*
       * Storefront Pro's card price lives on the plans, not the catalog:
       * it is billed through subscription_plans, so the cheapest paid
       * plan is its advertised "from" price (the static catalog anchor
       * only applies when no paid plan exists).
       */
      const { rows: priceRows } = await db.query(
        `
          SELECT MIN(price)::numeric AS "minPaidPrice"
          FROM subscription_plans
          WHERE active = TRUE
            AND price > 0
        `,
      );

      const minPaidPrice = Number(priceRows[0]?.minPaidPrice || 0);

      const { rows: activationRows } = await db.query(
        `
          SELECT
            "featureKey", status, "startedAt", "expiresAt",
            amount, "paymentType", "paymentRef", source, "adminNote"
          FROM feature_activations
          WHERE "tenantId" = $1
        `,
        [tenantId],
      );

      const byKey = Object.fromEntries(
        activationRows.map((row) => [row.featureKey, row]),
      );

      /*
       * Tenants who paid before the Storefront Pro feature existed have
       * no activation row yet - the plan promises them Pro, so materialize
       * it here (the same lazy pattern getEffectiveTenantSubscription uses
       * for free subscriptions). Future payment approvals and plan changes
       * write the row themselves, so this only ever runs for legacy rows.
       */
      if (
        !byKey[STOREFRONT_PRO_KEY] &&
        (await tenantHasStorefrontPro(tenantId))
      ) {
        await setStorefrontProActivation(tenantId, {
          status: "active",
          amount: minPaidPrice || 0,
        });

        const { rows: proRows } = await db.query(
          `
            SELECT
              "featureKey", status, "startedAt", "expiresAt",
              amount, "paymentType", "paymentRef", source, "adminNote"
            FROM feature_activations
            WHERE "tenantId" = $1
              AND "featureKey" = $2
            LIMIT 1
          `,
          [tenantId, STOREFRONT_PRO_KEY],
        );

        if (proRows[0]) byKey[STOREFRONT_PRO_KEY] = proRows[0];
      }

      return json({
        tenant: tenantRows[0],
        features: catalog.map((feature) => {
          const activation = byKey[feature.key] || null;

          return {
            ...feature,
            yearlyPrice:
              feature.key === STOREFRONT_PRO_KEY && minPaidPrice > 0
                ? minPaidPrice
                : feature.yearlyPrice,
            state: activation
              ? activation.status === "active"
                ? "active"
                : activation.status
              : "available",
            activation: activation
              ? {
                  status: activation.status,
                  startedAt: activation.startedAt,
                  expiresAt: activation.expiresAt,
                  amount: Number(activation.amount || 0),
                  paymentType: activation.paymentType,
                  paymentRef: activation.paymentRef,
                  source: activation.source || "tenant",
                  adminNote: activation.adminNote || null,
                }
              : null,
          };
        }),
        baseFeatureKey: BASE_FEATURE_KEY,
      });
    }

    /* =====================================================
       FEATURE PAYMENT REQUESTS

       The queue that stands between "tenant paid" and "tenant has
       access". Separate from subscription-payment-requests because
       features are priced individually from the `features` table,
       not from a plan.
    ===================================================== */

    if (action === "feature-requests") {
      /*
       * The filter is `status`, not `action` - `action` already names
       * the dispatcher verb, the same collision the audit log hit.
       */
      const status = url.searchParams.get("status") || "pending";

      const [requests, pendingCount] = await Promise.all([
        getFeatureRequests({
          status,
          limit: url.searchParams.get("limit") || 100,
        }),
        countPendingFeatureRequests(),
      ]);

      return json({ requests, pendingCount, status });
    }

    /* =====================================================
       PLATFORM AUDIT LOG
    ===================================================== */

    if (action === "audit-log") {
      /*
       * The filter is `type`, not `action` - `action` already names
       * the dispatcher verb in this route's query string, so
       * url.searchParams.get("action") would return "audit-log" and
       * filter the log down to zero rows.
       */
      const result = await getPlatformAuditLog({
        action: url.searchParams.get("type") || null,
        targetType: url.searchParams.get("targetType") || null,
        targetId: url.searchParams.get("targetId") || null,
        limit: url.searchParams.get("limit") || 50,
        offset: url.searchParams.get("offset") || 0,
      });

      return json({
        ...result,
        actionLabels: PLATFORM_AUDIT_ACTION_LABELS,
        actions: Object.values(PLATFORM_AUDIT_ACTIONS),
      });
    }

    /* =====================================================
       ANALYTICS - TRAFFIC

       Platform-level visitor traffic: page views, unique visitors,
       login/signup attempts, top stores and pages. Answers "who,
       where and how many people are browsing the platform".
    ===================================================== */

    if (action === "analytics-traffic") {
      const result = await getTrafficSummary({
        days: url.searchParams.get("days") || 14,
        from: url.searchParams.get("from") || undefined,
        to: url.searchParams.get("to") || undefined,
      });

      return json(result);
    }

    /* =====================================================
       ANALYTICS - UNIQUE VISITORS

       One row per unique page-view visitor in the window, with
       their geo label (country + timezone), device, view/pages
       counts and first/last seen times. Searchable by visitor id
       or page path.
    ===================================================== */

    if (action === "analytics-visitors") {
      const result = await getTrafficVisitors({
        days: url.searchParams.get("days") || 14,
        from: url.searchParams.get("from") || undefined,
        to: url.searchParams.get("to") || undefined,
        query: url.searchParams.get("query") || "",
        limit: url.searchParams.get("limit") || 50,
        offset: url.searchParams.get("offset") || 0,
      });

      return json(result);
    }

    /* =====================================================
       ANALYTICS - ONE VISITOR'S VIEWS

       The full page-view timeline of a single unique visitor.
    ===================================================== */

    if (action === "analytics-visitor-views") {
      const visitorId = url.searchParams.get("visitorId");

      if (!visitorId) {
        return json({ error: "visitorId is required." }, 400);
      }

      const result = await getTrafficVisitorViews({
        visitorId,
        from: url.searchParams.get("from") || undefined,
        to: url.searchParams.get("to") || undefined,
        limit: url.searchParams.get("limit") || 50,
        offset: url.searchParams.get("offset") || 0,
      });

      return json(result);
    }

    /* =====================================================
       ANALYTICS - TENANT ACTIVITY SEARCH

       Every tenant with their login count, event count and last
       activity, filtered by name/slug - the "which tenants are
       engaged and how much" view.
    ===================================================== */

    if (action === "analytics-tenants") {
      const result = await getTenantActivitySearch({
        query: url.searchParams.get("query") || "",
        from: url.searchParams.get("from") || undefined,
        to: url.searchParams.get("to") || undefined,
        limit: url.searchParams.get("limit") || 50,
      });

      return json(result);
    }

    /* =====================================================
       ANALYTICS - ONE TENANT'S TIMELINE

       Full activity timeline for a single tenant plus their
       interest summary (how often each event type happened).
    ===================================================== */

    if (action === "analytics-tenant-activity") {
      const tenantId = url.searchParams.get("tenantId");

      if (!tenantId) {
        return json({ error: "tenantId is required." }, 400);
      }

      const result = await getTenantActivityTimeline({
        tenantId,
        from: url.searchParams.get("from") || undefined,
        to: url.searchParams.get("to") || undefined,
        limit: url.searchParams.get("limit") || 50,
        offset: url.searchParams.get("offset") || 0,
      });

      return json(result);
    }

    if (action === "analytics-tenant-activity-export") {
      const result = await getTenantActivityExport({
        query: url.searchParams.get("query") || "",
        from: url.searchParams.get("from") || undefined,
        to: url.searchParams.get("to") || undefined,
      });

      return json(result);
    }

    /* =====================================================
       ANALYTICS - RECENT ACTIVITY

       The latest tenant activity across all tenants - "what is
       happening right now" feed.
    ===================================================== */

    if (action === "analytics-recent") {
      const result = await getRecentActivity({
        limit: url.searchParams.get("limit") || 20,
        from: url.searchParams.get("from") || undefined,
        to: url.searchParams.get("to") || undefined,
      });

      return json(result);
    }

    if (action === "followups") {
      const q = url.searchParams.get("q") || "";
      const filter = url.searchParams.get("filter") || "open";
      const limit = url.searchParams.get("limit") || 300;

      const result = await getFollowupQueue({ q, filter, limit });

      return json(result);
    }

    if (action === "followup-detail") {
      const tenantId = url.searchParams.get("tenantId");

      if (!tenantId) {
        return json({ error: "tenantId is required." }, 400);
      }

      const result = await getFollowupDetail({ tenantId });

      return json(result);
    }

    if (action === "platform-team") {
      const db = getDb();

      const result = await db.query(`
        SELECT
          u.id,
          u.name,
          u.phone,
          u.role,
          u."tenantId",
          true AS "isActive"
        FROM users u
        WHERE u.role = 'admin' AND u."tenantId" IS NULL
        ORDER BY
          u.name ASC NULLS LAST
      `);

      return json({ users: result.rows });
    }

    if (action === "coupon-codes") {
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
        FROM coupon_codes
        ORDER BY "createdAt" DESC
      `);

      return json({ couponCodes: result.rows });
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
            t."whatsappNumber",
            t.address,
            t.template,
            t.industry,
            t."industrySetup",
            t.status,
            t."suspendedAt",
            t."suspensionReason",
            t."createdAt",
            (
              SELECT COUNT(*)::integer
              FROM feature_activations fa
              WHERE fa."tenantId" = t.id
                AND fa.status = 'active'
                AND fa.amount > 0
                AND (fa."expiresAt" IS NULL OR fa."expiresAt"::timestamptz > NOW())
            ) AS "activePaidFeatureCount"

          FROM tenants t
          ORDER BY t."createdAt" DESC NULLS LAST, t.name ASC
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

      const featureActivationsResult = await db.query(
        `
            SELECT
              fa.id,
              fa."featureKey",
              f.label AS "featureLabel",
              fa.status,
              fa."startedAt",
              fa."expiresAt",
              fa.amount
            FROM feature_activations fa
            LEFT JOIN features f ON f.key = fa."featureKey"
            WHERE fa."tenantId" = $1
            ORDER BY fa."createdAt" DESC
          `,
        [tenantId],
      );

      return json({
        tenant: tenantResult.rows[0],

        users: usersResult.rows,

        featureActivations: featureActivationsResult.rows,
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
            u.phone,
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

          WHERE s.status = 'active'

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
      spr."couponCode",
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
       PARTNERS
    ===================================================== */

    if (action === "partners") {
      const result = await listPartnerAccounts({
        status: url.searchParams.get("status"),
        accountType: url.searchParams.get("accountType"),
        search: url.searchParams.get("search"),
        limit: url.searchParams.get("limit"),
        offset: url.searchParams.get("offset"),
      });

      return json(result);
    }

    /* The team tree: every partner, their managers/agents, and the
       merchants each of them referred. */
    if (action === "partner-teams") {
      const result = await listPartnerTeamsWithReferrals({
        limit: url.searchParams.get("limit"),
      });

      return json(result);
    }

    if (action === "partner-overview") {
      const db = getDb();

      const [accountStats, commissionStats, payoutStats] = await Promise.all([
        db.query(`
          SELECT
            COUNT(*)::integer AS total,
            COUNT(*) FILTER (WHERE "accountType" = 'partner')::integer AS partners,
            COUNT(*) FILTER (WHERE "accountType" = 'manager')::integer AS managers,
            COUNT(*) FILTER (WHERE "accountType" = 'agent')::integer AS agents,
            COUNT(*) FILTER (WHERE status = 'pending_approval')::integer AS "pendingApproval",
            COUNT(*) FILTER (WHERE status = 'suspended')::integer AS suspended
          FROM partner_accounts
        `),

        db.query(`
          SELECT
            COALESCE(SUM(amount) FILTER (WHERE status = 'pending'), 0) AS pending,
            COALESCE(SUM(amount) FILTER (WHERE status IN ('qualified', 'payable')), 0) AS available,
            COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0) AS paid,
            COALESCE(SUM(amount) FILTER (WHERE status = 'reversed' AND "reversalOfId" IS NULL), 0) AS reversed
          FROM commissions
        `),

        db.query(`
          SELECT
            COUNT(*) FILTER (WHERE status = 'pending')::integer AS "pendingPayouts",
            COALESCE(SUM(amount) FILTER (WHERE status = 'pending'), 0) AS "pendingAmount"
          FROM payouts
        `),
      ]);

      return json({
        accounts: accountStats.rows[0] || {},
        commissions: commissionStats.rows[0] || {},
        payouts: payoutStats.rows[0] || {},
        settings: await getPartnerSettings(),
      });
    }

    if (action === "partner-commissions") {
      const commissions = await listAllCommissions({
        status: url.searchParams.get("status"),
        accountId: url.searchParams.get("accountId"),
        tenantId: url.searchParams.get("tenantId"),
        limit: url.searchParams.get("limit"),
      });

      return json({ commissions });
    }

    if (action === "partner-payouts") {
      const payouts = await listPayouts({
        status: url.searchParams.get("status"),
        periodMonth: url.searchParams.get("periodMonth"),
        accountId: url.searchParams.get("accountId"),
      });

      return json({ payouts });
    }

    if (action === "partner-payout-commissions") {
      const payoutId = url.searchParams.get("payoutId");

      if (!payoutId) {
        return json({ error: "payoutId is required." }, 400);
      }

      return json({ commissions: await getPayoutCommissions(payoutId) });
    }

    if (action === "partner-commission-settings") {
      return json({ settings: await getPartnerSettings() });
    }

    /* =====================================================
       WHATSAPP MESSAGING CONFIG

       Senders and templates are deployment configuration, not rows in the
       database - the hook in hexatech-platform owns the actual templates.
       Returning the config lets the admin UI render dropdowns and the exact
       variable fields each template expects.
    ===================================================== */

    if (action === "whatsapp-messaging-config") {
      return json(getWhatsappMessagingConfig());
    }

    if (action === "whatsapp-message-history") {
      return json({
        messages: await listWhatsappMessageHistory(
          url.searchParams.get("limit") || 50,
        ),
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
          "features",
          "tenants",
          "tenant",
          "tenant-features",
          "feature-requests",
          "audit-log",
          "analytics-traffic",
          "analytics-visitors",
          "analytics-visitor-views",
          "analytics-tenants",
          "analytics-tenant-activity",
          "analytics-recent",
          "bulk-data",
          "followups",
          "platform-team",
          "users",
          "whatsapp-messaging-config",
          "whatsapp-message-history",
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
    const permissionError = authorizePlatformAction(auth.user, action);

    if (permissionError) {
      return permissionError;
    }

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
       SEND WHATSAPP TEMPLATE (manual, admin-only)

       Recipients are platform-level identities: a store (tenant) or a
       platform user. The number and default variable values are resolved
       server-side - the browser only chooses the recipient, sender,
       template and fills that template's variables.
    ===================================================== */

    if (action === "send-whatsapp-message") {
      const recipientType = body.recipientType === "user" ? "user" : "tenant";
      const recipientId = normalizeText(body.recipientId);
      const sender = normalizeText(body.sender);
      const templateKey = normalizeText(body.template);
      const rawVariables =
        body.variables &&
        typeof body.variables === "object" &&
        !Array.isArray(body.variables)
          ? body.variables
          : {};

      if (!recipientId) {
        return json({ error: "Choose a recipient." }, 400);
      }

      if (!sender || !templateKey) {
        return json({ error: "Choose a sender and a template." }, 400);
      }

      const config = getWhatsappMessagingConfig();
      const senderConfig = config.senders.find((item) => item.id === sender);
      const templateConfig = config.templates.find(
        (item) => item.key === templateKey,
      );

      if (!senderConfig) {
        return json({ error: "Unknown WhatsApp sender." }, 400);
      }

      if (!templateConfig) {
        return json({ error: "Unknown WhatsApp template." }, 400);
      }

      let recipient;
      let phone;
      let defaults = {};

      if (recipientType === "tenant") {
        const result = await db.query(
          `SELECT id, name, slug, phone, "whatsappNumber"
             FROM tenants WHERE id = $1`,
          [recipientId],
        );

        recipient = result.rows[0];

        if (!recipient) {
          return json({ error: "Store not found." }, 404);
        }

        phone = recipient.whatsappNumber || recipient.phone;
        defaults = { name: recipient.name, slug: recipient.slug };
      } else {
        const result = await db.query(
          `SELECT u.id, u.name, u.email, u.phone, t.slug AS "tenantSlug"
             FROM users u
             LEFT JOIN tenants t ON t.id = u."tenantId"
            WHERE u.id = $1`,
          [recipientId],
        );

        recipient = result.rows[0];

        if (!recipient) {
          return json({ error: "User not found." }, 404);
        }

        phone = recipient.phone;
        defaults = {
          name: recipient.name || recipient.email,
          slug: recipient.tenantSlug,
        };
      }

      const cleanPhone = normalizePhone(phone);

      if (!cleanPhone) {
        return json(
          { error: "This recipient has no valid WhatsApp number on file." },
          400,
        );
      }

      if (!isWhatsappMessagingConfigured()) {
        return json(
          {
            error:
              "WhatsApp messaging is not configured. Set HEXATECH_PLATFORM_URL and MESSAGING_API_KEY.",
          },
          503,
        );
      }

      /*
       * The admin can override any variable; blanks fall back to the
       * recipient's own record so a store's name/slug are pre-filled by
       * default without trusting the browser to send them.
       */
      const variables = {};

      for (const variable of templateConfig.variables) {
        const value =
          normalizeText(rawVariables[variable.key]) ||
          normalizeText(defaults[variable.key]);

        if (!value) {
          return json(
            { error: `${variable.label} is required for this template.` },
            400,
          );
        }

        variables[variable.key] = value;
      }

      const { bodyParams, components } = buildWhatsappTemplateParts(
        templateConfig,
        variables,
      );

      const recipientLabel =
        recipient.name || recipient.email || recipient.slug || cleanPhone;

      /*
       * Insert the row before sending so a delivery callback that arrives
       * quickly can still find it. History logging is best-effort - a logging
       * failure must not stop an otherwise valid send.
       */
      const record = await recordWhatsappMessage({
        recipientType,
        recipientId,
        recipientLabel,
        phone: cleanPhone,
        sender: senderConfig.id,
        template: templateConfig.key,
        variables,
        sentBy: auth.user?.id || auth.user?.email || null,
      }).catch((error) => {
        console.error("PLATFORM WHATSAPP LOG ERROR:", error);
        return null;
      });

      let result;

      try {
        result = await sendWhatsappTemplate({
          to: cleanPhone,
          templateName: templateConfig.key,
          bodyParams,
          components,
          languageCode: templateConfig.languageCode,
        });
      } catch (error) {
        console.error("PLATFORM WHATSAPP SEND ERROR:", error);

        result = {
          ok: false,
          error: error?.message || "WhatsApp could not be sent.",
          status: null,
          retryable: true,
        };
      }

      if (!result?.ok) {
        if (record?.id) {
          await updateWhatsappMessageStatus({
            messageId: record.id,
            status: WHATSAPP_MESSAGE_STATUSES.failed,
            error: result?.error || "WhatsApp could not be sent.",
          }).catch(() => {});
        }

        return json(
          {
            error: result?.error || "WhatsApp could not be sent.",
            retryable: Boolean(result?.retryable),
          },
          502,
        );
      }

      if (record?.id) {
        await updateWhatsappMessageStatus({
          messageId: record.id,
          status: WHATSAPP_MESSAGE_STATUSES.sent,
          providerMessageId: result.messageId || null,
        }).catch(() => {});
      }

      await logPlatformAction({
        action: PLATFORM_AUDIT_ACTIONS.whatsapp_template_sent,
        user: auth.user,
        targetType: recipientType,
        targetId: recipientId,
        targetLabel: recipientLabel,
        summary: `Sent ${templateConfig.key} to ${recipientLabel}`,
        detail: {
          messageId: record?.id || null,
          providerMessageId: result.messageId || null,
          sender: senderConfig.id,
          template: templateConfig.key,
          variables,
          phone: cleanPhone,
        },
      });

      return json({
        success: true,
        messageId: record?.id || null,
        providerMessageId: result.messageId || null,
        sender: senderConfig.id,
        template: templateConfig.key,
      });
    }

    /* =====================================================
       CREATE PARTNER (admin-invited)
    ===================================================== */

    if (action === "create-partner") {
      /*
       * An admin may add a store owner as a partner on the SAME phone the
       * owner already uses for their store. The two logins live in
       * separate tables (`users` vs `partner_accounts`), so the number can
       * legitimately exist in both. When no tenant is passed we look the
       * owner up by phone and link the two identities.
       */
      const tenant = body.tenantId
        ? { id: body.tenantId }
        : await findTenantForOwnerPhone(body.phone).catch(() => null);

      const result = await registerPartner({
        name: body.name,
        phone: body.phone,
        email: body.email,
        payoutMethod: body.payoutMethod,
        payoutDetails: body.payoutDetails,
        tenantId: tenant?.id || null,
        adminInvite: true,
      });

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      /* An admin-created partner is trusted: activate immediately. */
      let account = result.account;

      if (account.status !== "active") {
        const approved = await approvePartnerAccount(account.id, auth.user);

        if (approved.ok) account = approved.account;
      }

      await logPlatformAction({
        action: PLATFORM_AUDIT_ACTIONS.partner_created,
        user: auth.user,
        targetType: "partner",
        targetId: account.id,
        targetLabel: account.name || account.phone,
        summary: `Created partner ${account.name || account.phone}${
          tenant?.id ? " (linked to their store)" : ""
        }`,
        detail: {
          phone: account.phone,
          referralCode: account.referralCode,
          linkedTenantId: tenant?.id || null,
          existingAccount: Boolean(result.existing),
          promoted: Boolean(result.promoted),
        },
      });

      return json(
        { success: true, account, linkedTenantId: tenant?.id || null },
        201,
      );
    }

    if (action === "add-followup-note") {
      const { tenantId, note, status } = body || {};

      if (!tenantId) {
        return json(
          { error: "tenantId is required." },
          400,
        );
      }

      if (!note || !String(note).trim()) {
        return json(
          { error: "Discussion note is required." },
          400,
        );
      }

      const result = await addFollowupNote({
        tenantId,
        note: String(note).trim(),
        status: status || "open",
        createdBy: auth.user?.id || auth.user?.email || null,
        createdByName: auth.user?.name || null,
      });

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      return json({ success: true, note: result.note }, 201);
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
          SELECT id, name, template, industry, "storefrontSettings"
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

      const labelKind = resolveProductLabel(tenant).kind;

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

          const dietValue = parseDiet(product?.diet, labelKind);

          if (
            product?.diet !== undefined &&
            product?.diet !== null &&
            product?.diet !== "" &&
            !dietValue
          ) {
            skippedProducts.push({
              row: product?.row ?? null,
              product,
              reason:
                labelKind === "gender"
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
            diet: normalizeProductValue(dietValue, labelKind),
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

        await backfillProductSlugs(getDb());
        await migrateProductSlugs(getDb());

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

    if (action === "create-coupon-code") {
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
            INSERT INTO coupon_codes (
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

        return json({ success: true, couponCode: result.rows[0] }, 201);
      } catch (error) {
        if (error?.code === "23505") {
          return json({ error: "Coupon code already exists." }, 400);
        }

        throw error;
      }
    }

    if (action === "toggle-coupon-code") {
      const result = await db.query(
        `
          UPDATE coupon_codes
          SET active = $1
          WHERE id = $2
          RETURNING *
        `,
        [body.active === true, body.id],
      );

      if (!result.rows[0])
        return json({ error: "Coupon code not found." }, 404);

      return json({ success: true, couponCode: result.rows[0] });
    }

    if (action === "update-coupon-code") {
      const {
        id,
        code,
        discountType = "percent",
        discountValue,
        maxUses,
        expiresAt,
        active,
      } = body;

      if (!id) return json({ error: "Coupon code id is required." }, 400);

      const existing = await db.query(
        `SELECT * FROM coupon_codes WHERE id = $1`,
        [id],
      );

      if (!existing.rows[0])
        return json({ error: "Coupon code not found." }, 404);

      const normalizedCode = String(code ?? existing.rows[0].code)
        .trim()
        .toUpperCase();
      const numericValue = Number(
        discountValue ?? existing.rows[0].discountValue,
      );
      const rawMaxUses =
        maxUses === undefined ? existing.rows[0].maxUses : maxUses;
      const numericMaxUses =
        rawMaxUses === "" || rawMaxUses === null || rawMaxUses === undefined
          ? null
          : Number(rawMaxUses);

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

      if (
        numericMaxUses !== null &&
        numericMaxUses < Number(existing.rows[0].usedCount || 0)
      ) {
        return json(
          {
            error: `Max uses cannot be below the ${existing.rows[0].usedCount} already recorded.`,
          },
          400,
        );
      }

      try {
        const result = await db.query(
          `
            UPDATE coupon_codes
            SET
              code = $2,
              "discountType" = $3,
              "discountValue" = $4,
              "maxUses" = $5,
              "expiresAt" = $6,
              active = $7
            WHERE id = $1
            RETURNING *
          `,
          [
            id,
            normalizedCode,
            discountType,
            numericValue,
            numericMaxUses,
            expiresAt || null,
            active === undefined ? existing.rows[0].active : active === true,
          ],
        );

        if (!result.rows[0])
          return json({ error: "Coupon code not found." }, 404);

        return json({ success: true, couponCode: result.rows[0] });
      } catch (error) {
        if (error?.code === "23505") {
          return json({ error: "Coupon code already exists." }, 400);
        }

        throw error;
      }
    }

    if (action === "delete-coupon-code") {
      if (!body.id) return json({ error: "Coupon code id is required." }, 400);

      const result = await db.query(
        `
          DELETE FROM coupon_codes
          WHERE id = $1
          RETURNING id, code
        `,
        [body.id],
      );

      if (!result.rows[0])
        return json({ error: "Coupon code not found." }, 404);

      return json({ success: true, deleted: result.rows[0] });
    }

    /* =====================================================
       UNKNOWN POST ACTION
    ===================================================== */

    return json(
      {
        error: "Unknown platform POST action.",

        availableActions: [
          "add-followup-note",
          "bulk-data",
          "create-free-subscription",
          "create-plan",
          "send-whatsapp-message",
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
  /* =====================================================
   ANALYTICS TRACKING
=================================================== */

  if (action === "track-event") {
    const { eventType, data, tenantId } = body || {};

    if (!eventType) {
      return json({ error: "eventType is required." }, 400);
    }

    // Log the event for platform audit
    try {
      // Store event in a simple tracking table or log
      // This is a best-effort track - don't block the request
      console.log("Tracked event:", {
        eventType,
        data,
        tenantId,
        timestamp: Date.now(),
      });

      // Could also log to platform audit for platform-visible events
      if (tenantId) {
        await logPlatformAction({
          action: "analytics-track",
          user: auth.user,
          targetType: "tenant",
          targetId: tenantId,
          targetLabel: tenantId,
          summary: `Analytics event: ${eventType}`,
          detail: { eventType, hasData: !!data, timestamp: Date.now() },
        });
      }
    } catch (logError) {
      console.error("Failed to log analytics event:", logError);
    }

    return json({ success: true });
  }

  /* =========================================================
   PUT
=================================================== */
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

    let body;
    try {
      body = await request.json();
    } catch (error) {
      return json(
        {
          error: "Invalid or empty request body. JSON is required.",
        },
        400,
      );
    }

    const { tenantId, planId } = body;

    const url = new URL(request.url);

    const action = body.action || url.searchParams.get("action");
    const permissionError = authorizePlatformAction(auth.user, action);

    if (permissionError) {
      return permissionError;
    }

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
         * Keep the Storefront Pro feature row in step: an approved paid
         * plan activates the base-plan feature inside the same
         * transaction, so "payment approved, subscription activated"
         * and "Storefront Pro is on" are one atomic unit.
         */
        if (Number(paymentRequest.planPrice || 0) > 0) {
          await setStorefrontProActivation(paymentRequest.tenantId, {
            status: "active",
            amount: Number(
              paymentRequest.amount || paymentRequest.planPrice || 0,
            ),
            paymentRef: paymentRequest.upiTransactionId || null,
            client,
          });
        }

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

        /*
         * Book partner commissions after the commit: the subscription is
         * live, and a commission-engine failure must never undo a
         * confirmed payment. Idempotent via the unique index.
         */
        try {
          await calculateCommissionsForPayment({
            tenantId: paymentRequest.tenantId,
            sourceType: "subscription_payment",
            sourceRequestId: paymentRequestId,
            amount: Number(
              paymentRequest.amount || paymentRequest.planPrice || 0,
            ),
            approvedAt: new Date().toISOString(),
          });
        } catch (commissionError) {
          console.error(
            `Partner commission booking failed for subscription request ${paymentRequestId}:`,
            commissionError,
          );
        }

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
        spr."couponCode",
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
       * coupon discount captured when the request was submitted.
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
       * Prevent duplicate active subscriptions - with one deliberate
       * exception: a business on the FREE plan holds an active row too
       * (that row is the free tier itself), and its payment request is an
       * upgrade, not a duplicate. Refusing every active row here made free
       * → paid approvals impossible on platform/subscriptions ("This
       * business already has an active subscription." every time), so a
       * free existing row is swapped over to the requested plan below.
       * An existing PAID subscription still errors - two paid plans at
       * once is the ambiguity this guard exists for.
       */
      const existingSubscriptionResult = await db.query(
        `
      SELECT
        s.id,
        s.status,
        p.price AS "planPrice"
      FROM subscriptions s

      INNER JOIN subscription_plans p
        ON p.id = s."planId"

      WHERE s."tenantId" = $1
        AND s.status = 'active'
      ORDER BY s."createdAt" DESC
      LIMIT 1
    `,
        [paymentRequest.tenantId],
      );

      const existingSubscription = existingSubscriptionResult.rows[0];

      /* Price 0 (Starter / Pay-as-you-go) = the free tier being upgraded. */
      const upgradingFromFreePlan = Boolean(
        existingSubscription &&
        Number(existingSubscription.planPrice || 0) <= 0,
      );

      if (existingSubscription && !upgradingFromFreePlan) {
        return json(
          {
            error: "This business already has an active subscription.",
          },
          400,
        );
      }

      /*
       * The upgrade reuses the tenant's existing row instead of inserting
       * a second one, so `tenants.subscriptionId` keeps pointing at the
       * one live subscription and no free husk is left active behind it.
       */
      const subscriptionId = upgradingFromFreePlan
        ? existingSubscription.id
        : crypto.randomUUID();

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
       * Write it: a fresh row for a tenant with no subscription, or swap
       * the free row over to the paid plan just approved.
       */
      if (upgradingFromFreePlan) {
        await db.query(
          `
      UPDATE subscriptions
      SET
        "planId" = $2,
        amount = $3,
        "startedAt" = $4,
        "expiresAt" = $5,
        "autoRenew" = false
      WHERE id = $1
        AND status = 'active'
    `,
          [
            subscriptionId,
            paymentRequest.planId,
            requestAmount,
            startedAtText,
            expiresAtText,
          ],
        );
      } else {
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
      }

      /*
       * Keep the Storefront Pro feature row in step: an approved paid
       * plan activates the base-plan feature alongside the subscription.
       */
      if (Number(paymentRequest.planPrice || 0) > 0) {
        await setStorefrontProActivation(paymentRequest.tenantId, {
          status: "active",
          amount: requestAmount,
          paymentRef: paymentRequest.upiTransactionId || null,
        });
      }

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

      /*
       * Book partner commissions - best-effort, after the payment is
       * confirmed, never blocking the approval.
       */
      try {
        await calculateCommissionsForPayment({
          tenantId: paymentRequest.tenantId,
          sourceType: "subscription_payment",
          sourceRequestId: paymentRequestId,
          amount: Number(requestAmount || paymentRequest.amount || 0),
          approvedAt: new Date().toISOString(),
        });
      } catch (commissionError) {
        console.error(
          `Partner commission booking failed for subscription request ${paymentRequestId}:`,
          commissionError,
        );
      }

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

      const reference = String(
        body.reference || body.paymentReference || body.note || "",
      ).trim();

      const plan = await getSubscriptionPlan(planId);

      if (!plan) {
        return json(
          {
            error: "Subscription plan not found.",
          },
          404,
        );
      }

      if (!plan.active) {
        return json(
          {
            error: "Subscription plan is inactive.",
          },
          400,
        );
      }

      /*
       * A paid plan is an entitlement a tenant would otherwise pay for,
       * so an admin may only assign it with a recorded payment
       * reference. Free plans / downgrades need no reference.
       */
      if (Number(plan.price || 0) > 0 && !reference) {
        return json(
          {
            error: "A payment reference is required to assign a paid plan.",
          },
          400,
        );
      }

      const tenantResult = await db.query(
        `
            SELECT id, name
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

      /*
       * Idempotency: if the tenant is already on this exact plan, do not
       * churn subscription rows (this is what produced duplicate
       * subscriptions when the Change button was saved twice).
       */
      const currentResult = await db.query(
        `
            SELECT "planId"
            FROM subscriptions
            WHERE "tenantId" = $1
              AND status = 'active'
            ORDER BY "createdAt" DESC
            LIMIT 1
          `,
        [tenantId],
      );

      const previousPlanId = currentResult.rows[0]?.planId || null;

      if (previousPlanId === planId) {
        return json({
          success: true,
          unchanged: true,
          subscription: await getTenantSubscription(tenantId),
        });
      }

      const subscription = await changeTenantSubscription({
        tenantId,
        planId,
      });

      /*
       * A direct plan change supersedes any pending payment request for
       * this tenant, so none is left dangling to be double-charged or
       * approved against an already-active plan.
       */
      await db.query(
        `
            UPDATE subscription_payment_requests
            SET
              status = 'rejected',
              "reviewedAt" = NOW()::text,
              "reviewedBy" = $1,
              "adminNote" = $2
            WHERE "tenantId" = $3
              AND status = 'pending'
          `,
        [
          auth.user.id,
          reference
            ? `Superseded by admin plan change (ref: ${reference}).`
            : "Superseded by admin plan change.",
          tenantId,
        ],
      );

      await logPlatformAction({
        action: PLATFORM_AUDIT_ACTIONS.subscription_change,
        user: auth.user,
        targetType: "tenant",
        targetId: tenantId,
        targetLabel: tenant.name,
        summary: `Changed ${tenant.name} plan to ${plan.name}`,
        detail: {
          planId,
          planSlug: plan.slug,
          planName: plan.name,
          price: Number(plan.price || 0),
          previousPlanId,
          reference: reference || null,
        },
      });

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
       UPDATE USER
     ===================================================== */

    if (action === "update-user") {
      const { userId, name, phone } = body;

      if (!userId) {
        return json(
          {
            error: "userId is required.",
          },
          400,
        );
      }

      if (!name) {
        return json(
          {
            error: "Name is required.",
          },
          400,
        );
      }

      const cleanPhone = normalizePhone(phone);

      await db.query(
        `
          UPDATE users
          SET
            name = $1,
            phone = $2
          WHERE id = $3
        `,
        [name, cleanPhone || null, userId],
      );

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
       CREATE PLATFORM USER
    ===================================================== */

    if (action === "create-platform-user") {
      const { name, phone, platformPermissions } = body;

      if (!name) {
        return json({ error: "Name is required." }, 400);
      }

      if (!phone) {
        return json({ error: "Phone number is required." }, 400);
      }

      const cleanPhone = normalizePhone(phone);

      if (!cleanPhone) {
        return json({ error: "A valid phone number is required." }, 400);
      }

      const result = await db.query(
        `
          INSERT INTO users (name, phone, role, "tenantId", platformPermissions, isActive, "createdAt")
          VALUES ($1, $2, 'admin', NULL, $3, true, NOW())
          RETURNING id, name, phone, role, "tenantId", platformPermissions, isActive
        `,
        [name, cleanPhone, platformPermissions || []]
      );

      return json({
        success: true,
        user: result.rows[0] || null,
      });
    }

    /* =====================================================
       UPDATE PLATFORM USER
    ===================================================== */

    if (action === "update-platform-user") {
      const { userId, name, phone, platformPermissions, isActive } = body;

      if (!userId) {
        return json({ error: "userId is required." }, 400);
      }

      const updateFields = [];
      const values = [];
      let paramIndex = 1;

      if (name !== undefined) {
        updateFields.push(`name = $${paramIndex}`);
        values.push(name);
        paramIndex++;
      }

      if (phone !== undefined) {
        const cleanPhone = normalizePhone(phone);

        if (!cleanPhone) {
          return json({ error: "A valid phone number is required." }, 400);
        }

        updateFields.push(`phone = $${paramIndex}`);
        values.push(cleanPhone);
        paramIndex++;
      }

      if (platformPermissions !== undefined) {
        updateFields.push(`platformPermissions = $${paramIndex}`);
        values.push(platformPermissions || []);
        paramIndex++;
      }

      if (isActive !== undefined) {
        updateFields.push(`isActive = $${paramIndex}`);
        values.push(isActive);
        paramIndex++;
      }

      values.push(userId);

      await db.query(
        `
          UPDATE users
          SET ${updateFields.join(", ")}
          WHERE id = $${paramIndex}
        `,
        values
      );

      const result = await db.query(
        `
          SELECT
            id,
            name,
            phone,
            role,
            "tenantId",
            platformPermissions,
            isActive
          FROM users
          WHERE id = $1
        `,
        [userId]
      );

      return json({
        success: true,
        user: result.rows[0] || null,
      });
    }

    /* =====================================================
       PLATFORM ACCESS CONTROL

       Suspend or restore a tenant. Reversible by design: this
       flips a flag, never deletes a row, so every record the
       business created is intact when access comes back.
    ===================================================== */

    if (action === "set-tenant-access") {
      if (!tenantId) {
        return json({ error: "tenantId is required." }, 400);
      }

      const { status, reason } = body;

      if (!TENANT_STATUSES.includes(status)) {
        return json(
          {
            error: "status must be 'active' or 'suspended'.",
          },
          400,
        );
      }

      const result = await setTenantAccess({ tenantId, status, reason });

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      const isSuspended = status === "suspended";

      await logPlatformAction({
        action: isSuspended
          ? PLATFORM_AUDIT_ACTIONS.tenant_suspend
          : PLATFORM_AUDIT_ACTIONS.tenant_restore,
        user: auth.user,
        targetType: "tenant",
        targetId: tenantId,
        targetLabel: result.tenant.name,
        summary: isSuspended
          ? `Suspended ${result.tenant.name}`
          : `Restored ${result.tenant.name}`,
        detail: {
          status,
          reason: isSuspended ? reason || DEFAULT_SUSPENSION_REASON : null,
        },
      });

      return json({
        success: true,
        status,
        tenant: result.tenant,
      });
    }

    /* =====================================================
       FEATURE PRICING

       Edit the admin-owned fields of a feature. Availability is a
       separate action so the audit log distinguishes "we repriced
       it" from "we turned it off".
    ===================================================== */

    if (action === "update-feature") {
      const featureKey = normalizeText(body.featureKey);

      if (!featureKey) {
        return json({ error: "featureKey is required." }, 400);
      }

      const before = await getPlatformFeatureCatalog().then((catalog) =>
        catalog.find((feature) => feature.key === featureKey),
      );

      const result = await updateFeature(featureKey, {
        label: body.label,
        description: body.description,
        icon: body.icon,
        yearlyPrice: body.yearlyPrice,
        sortOrder: body.sortOrder,
      });

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      /*
       * Log only the fields that actually moved, so the entry reads
       * as a diff rather than a full snapshot.
       */
      const changes = {};

      for (const field of [
        "label",
        "description",
        "icon",
        "yearlyPrice",
        "sortOrder",
      ]) {
        const next = result.feature[field] ?? null;
        const previous = before?.[field] ?? null;

        if (String(next) !== String(previous)) {
          changes[field] = { from: previous, to: next };
        }
      }

      if (Object.keys(changes).length) {
        await logPlatformAction({
          action: PLATFORM_AUDIT_ACTIONS.feature_update,
          user: auth.user,
          targetType: "feature",
          targetId: featureKey,
          targetLabel: result.feature.label,
          summary: `Updated ${result.feature.label}`,
          detail: { changes },
        });
      }

      return json({ success: true, feature: result.feature });
    }

    /* =====================================================
       FEATURE AVAILABILITY

       available - in the marketplace
       hidden    - not purchasable, existing activations keep working
       disabled  - global kill switch, off for every tenant now
    ===================================================== */

    if (action === "set-feature-availability") {
      const featureKey = normalizeText(body.featureKey);
      const status = normalizeText(body.status);

      if (!featureKey) {
        return json({ error: "featureKey is required." }, 400);
      }

      const result = await setFeatureAvailability(featureKey, status);

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      await logPlatformAction({
        action: PLATFORM_AUDIT_ACTIONS.feature_availability,
        user: auth.user,
        targetType: "feature",
        targetId: featureKey,
        targetLabel: result.feature.label,
        summary: `${result.feature.label} set to ${status}`,
        detail: { status, affectedTenants: result.affectedTenants },
      });

      return json({
        success: true,
        feature: result.feature,
        affectedTenants: result.affectedTenants,
      });
    }

    /* =====================================================
       PER-TENANT FEATURE OVERRIDE

       Grant or revoke a feature for one store, outside the
       tenant's own Features page. Grants are recorded at zero with
       source='admin' and an audit note - used for comps and for
       payments taken offline.
    ===================================================== */

    /* =====================================================
       REVIEW A FEATURE PAYMENT REQUEST

       Approve = the money is confirmed, so the features switch on
       (atomically, as a bundle). Reject = nothing activates and the
       tenant is told why, so they can fix it and pay again.
    ===================================================== */

    if (action === "review-feature-request") {
      const requestId = normalizeText(body.requestId);
      const decision = normalizeText(body.decision);
      const note = normalizeText(body.note) || null;
      const reason = normalizeText(body.reason) || null;

      if (!requestId) {
        return json({ error: "requestId is required." }, 400);
      }

      if (!["approve", "reject"].includes(decision)) {
        return json({ error: "decision must be 'approve' or 'reject'." }, 400);
      }

      const result =
        decision === "approve"
          ? await approveFeatureRequest({
              requestId,
              admin: auth.user,
              adminNote: note,
            })
          : await rejectFeatureRequest({
              requestId,
              admin: auth.user,
              reason,
            });

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      return json({
        success: true,
        message:
          decision === "approve"
            ? `Approved - ${result.activations?.length || 0} feature(s) are now active.`
            : "Request rejected. The tenant can submit a new payment.",
        request: result.request,
        activations: result.activations || null,
      });
    }

    if (action === "set-tenant-feature") {
      const featureKey = normalizeText(body.featureKey);
      const operation = normalizeText(body.operation);
      const adminNote = body.adminNote ? String(body.adminNote).trim() : null;

      if (!tenantId) {
        return json({ error: "tenantId is required." }, 400);
      }

      if (!featureKey) {
        return json({ error: "featureKey is required." }, 400);
      }

      /*
       * Note: the sub-operation is `operation`, not a second `action`
       * - `action` already names the dispatcher verb, and a duplicate
       * key in the JSON body would silently win over it.
       */
      if (!["activate", "deactivate"].includes(operation)) {
        return json(
          { error: "operation must be 'activate' or 'deactivate'." },
          400,
        );
      }

      const { rows: tenantRows } = await db.query(
        `
          SELECT id, name FROM tenants WHERE id = $1 LIMIT 1
        `,
        [tenantId],
      );

      if (!tenantRows[0]) {
        return json({ error: "Tenant not found." }, 404);
      }

      const feature = await getFeatureRecord(featureKey);

      if (!feature) {
        return json({ error: "Unknown feature." }, 400);
      }

      /*
       * Granting IS how a payment becomes access, so it carries proof.
       * `isComp` is the deliberate no-cost path and must come with a
       * note; grantFeature enforces both and explains the refusal.
       */
      const paymentRef = normalizeText(body.paymentRef) || null;
      const isComp = body.isComp === true || body.isComp === "true";

      const result =
        operation === "activate"
          ? await grantFeature({
              tenantId,
              featureKey,
              adminId: auth.user.id || auth.user.userId || null,
              adminNote,
              paymentRef,
              amount: body.amount,
              isComp,
            })
          : await revokeFeature({ tenantId, featureKey });

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      await logPlatformAction({
        action:
          operation === "activate"
            ? PLATFORM_AUDIT_ACTIONS.feature_grant
            : PLATFORM_AUDIT_ACTIONS.feature_revoke,
        user: auth.user,
        targetType: "tenant",
        targetId: tenantId,
        targetLabel: tenantRows[0].name,
        summary: `${operation === "activate" ? "Granted" : "Revoked"} ${feature.label} for ${tenantRows[0].name}`,
        detail: {
          featureKey,
          featureLabel: feature.label,
          note: adminNote,
          isComp,
          paymentRef,
          amount: result.activation?.amount ?? null,
          expiresAt: result.activation?.expiresAt || null,
        },
      });

      return json({ success: true, ...result });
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

      /*
       * A template change from the admin is a business type change: the
       * stored product-label override is cleared so the new type's signup
       * defaults apply (same as the dedicated type route and signup).
       */
      if (body.template !== undefined) {
        const { rows: currentRows } = await db.query(
          `SELECT template FROM tenants WHERE id = $1 LIMIT 1`,
          [tenantId],
        );

        if (body.template !== (currentRows[0]?.template || "")) {
          updates.push('"storefrontSettings" = NULL');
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
       PARTNER LIFECYCLE
    ===================================================== */

    if (action === "approve-partner") {
      const { accountId } = body;

      if (!accountId) {
        return json({ error: "accountId is required." }, 400);
      }

      const result = await approvePartnerAccount(accountId, auth.user);

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      await logPlatformAction({
        action: PLATFORM_AUDIT_ACTIONS.partner_approved,
        user: auth.user,
        targetType: "partner",
        targetId: result.account.id,
        targetLabel: result.account.name || result.account.phone,
        summary: `Approved partner ${result.account.name || result.account.phone}`,
        detail: { referralCode: result.account.referralCode },
      });

      return json({ success: true, account: result.account });
    }

    if (action === "reject-partner") {
      const { accountId, reason } = body;

      if (!accountId) {
        return json({ error: "accountId is required." }, 400);
      }

      const result = await rejectPartnerAccount(accountId, reason);

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      await logPlatformAction({
        action: PLATFORM_AUDIT_ACTIONS.partner_rejected,
        user: auth.user,
        targetType: "partner",
        targetId: result.account.id,
        targetLabel: result.account.name || result.account.phone,
        summary: `Rejected partner ${result.account.name || result.account.phone}`,
        detail: { reason: reason || null },
      });

      return json({ success: true, account: result.account });
    }

    if (action === "update-partner-status") {
      const { accountId, status, reason } = body;

      if (!accountId || !status) {
        return json({ error: "accountId and status are required." }, 400);
      }

      const before = await getPartnerAccountById(accountId);

      const result = await setPartnerAccountStatus(accountId, status, reason);

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      await logPlatformAction({
        action: PLATFORM_AUDIT_ACTIONS.partner_status,
        user: auth.user,
        targetType: "partner",
        targetId: result.account.id,
        targetLabel: result.account.name || result.account.phone,
        summary: `Partner status ${before?.status || "?"} → ${status}`,
        detail: {
          from: before?.status || null,
          to: status,
          reason: reason || null,
        },
      });

      return json({ success: true, account: result.account });
    }

    /* =====================================================
       COMMISSION SETTINGS
    ===================================================== */

    if (action === "update-partner-commission-settings") {
      const settings = await updatePartnerSettings(
        body.settings || body,
        auth.user.userId || auth.user.id,
      );

      await logPlatformAction({
        action: PLATFORM_AUDIT_ACTIONS.partner_settings_update,
        user: auth.user,
        targetType: "partner_settings",
        targetId: "default",
        summary: "Updated commission settings",
        detail: { settings },
      });

      return json({ success: true, settings });
    }

    /* =====================================================
       COMMISSION REVERSAL
    ===================================================== */

    if (action === "reverse-partner-commissions") {
      const { sourceType, sourceRequestId, reason } = body;

      if (!sourceType || !sourceRequestId) {
        return json(
          { error: "sourceType and sourceRequestId are required." },
          400,
        );
      }

      const result = await reverseCommissionsForPayment({
        sourceType,
        sourceRequestId,
        admin: auth.user,
        reason,
      });

      await logPlatformAction({
        action: PLATFORM_AUDIT_ACTIONS.commission_reverse,
        user: auth.user,
        targetType: "commission",
        targetId: sourceRequestId,
        summary: `Reversed ${result.reversed?.length || 0} commission(s) for ${sourceType}`,
        detail: {
          sourceType,
          sourceRequestId,
          reason,
          reversed: result.reversed,
        },
      });

      return json({ success: true, reversed: result.reversed });
    }

    /* =====================================================
       PAYOUT BATCH + STATUS
    ===================================================== */

    if (action === "create-partner-payout-batch") {
      const result = await createPayoutBatch({
        periodMonth: body.periodMonth,
        createdBy: auth.user.userId || auth.user.id,
      });

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      await logPlatformAction({
        action: PLATFORM_AUDIT_ACTIONS.partner_payout_batch,
        user: auth.user,
        targetType: "payout",
        targetId: result.periodMonth,
        summary: `Generated ${result.payouts.length} payout(s) for ${result.periodMonth}`,
        detail: {
          periodMonth: result.periodMonth,
          count: result.payouts.length,
          total: result.payouts.reduce(
            (sum, p) => sum + Number(p.amount || 0),
            0,
          ),
        },
      });

      return json({ success: true, ...result });
    }

    if (action === "approve-partner-payout") {
      const { payoutId } = body;

      if (!payoutId) {
        return json({ error: "payoutId is required." }, 400);
      }

      const result = await approvePayout(payoutId, auth.user);

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      await logPlatformAction({
        action: PLATFORM_AUDIT_ACTIONS.partner_payout_approve,
        user: auth.user,
        targetType: "payout",
        targetId: payoutId,
        summary: `Approved payout of ${result.payout.amount}`,
        detail: { payoutId, amount: result.payout.amount },
      });

      return json({ success: true, payout: result.payout });
    }

    if (action === "mark-partner-payout-paid") {
      const { payoutId, reference, note } = body;

      if (!payoutId) {
        return json({ error: "payoutId is required." }, 400);
      }

      const result = await markPayoutPaid(payoutId, { reference, note });

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      await logPlatformAction({
        action: PLATFORM_AUDIT_ACTIONS.partner_payout_paid,
        user: auth.user,
        targetType: "payout",
        targetId: payoutId,
        summary: `Marked payout paid (${result.payout.amount})`,
        detail: {
          payoutId,
          amount: result.payout.amount,
          reference: reference || null,
        },
      });

      return json({ success: true, payout: result.payout });
    }

    if (action === "reject-partner-payout") {
      const { payoutId, reason } = body;

      if (!payoutId) {
        return json({ error: "payoutId is required." }, 400);
      }

      const result = await rejectPayout(payoutId, reason);

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      await logPlatformAction({
        action: PLATFORM_AUDIT_ACTIONS.partner_payout_reject,
        user: auth.user,
        targetType: "payout",
        targetId: payoutId,
        summary: `Rejected payout of ${result.payout.amount}`,
        detail: { payoutId, reason: reason || null },
      });

      return json({ success: true, payout: result.payout });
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
          "review-feature-request",
          "change-subscription",
          "update-user-role",
          "update-user",
          "update-tenant",
          "update-plan",
          "update-feature",
          "set-feature-availability",
          "set-tenant-feature",
          "set-tenant-access",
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
    const permissionError = authorizePlatformAction(auth.user, action);

    if (permissionError) {
      return permissionError;
    }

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
