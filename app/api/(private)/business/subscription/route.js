import crypto from "crypto";

import { getDb, ensureSchema } from "@/lib/mongodb";
import { extractToken, verifyToken } from "@/lib/auth";

import { json } from "@/api/_lib/helpers";
import {
  getTenantFeatureStates,
  deactivateFeature,
} from "@/lib/features";
import {
  createFeatureRequest,
  getTenantFeatureRequest,
  getPendingFeatureKeys,
  getFeatureBundlePrice,
} from "@/lib/feature-payments";
import {
  deactivateStorefrontPro,
  tenantHasStorefrontPro,
} from "@/lib/subscription";
import {
  getReferralDiscount,
  recordReferralUse,
} from "@/lib/referral-codes";
import { STOREFRONT_PRO_KEY } from "@/lib/modules";
import { logTenantActivity } from "@/lib/platform-analytics";

/* =========================================================
   GET AUTHENTICATED BUSINESS USER
========================================================= */

async function getAuthenticatedUser(request) {
  try {
    const token = extractToken(request);

    if (!token) {
      return null;
    }

    const payload = verifyToken(token);

    if (!payload || !payload.userId) {
      return null;
    }

    const db = getDb();

    const result = await db.query(
      `
        SELECT
          id,
          "tenantId" AS "tenantId",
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

    return result.rows[0] || null;
  } catch (error) {
    console.error("BUSINESS SUBSCRIPTION AUTH ERROR:", error);
    return null;
  }
}

/* =========================================================
   REQUIRE BUSINESS USER

   Plan reads (overview/current/plans/features) are needed by every
   dashboard role — staff pages read the tenant's plan to decide
   limits/banners, and rejecting them made staff pages fall back to
   "free plan" UI. Sensitive reads (payment history, pending payment
   requests, referral validation) and all billing mutations stay
   owner-only.
========================================================= */

const SUBSCRIPTION_READ_ROLES = ["owner", "manager", "staff", "super_admin"];

const SUBSCRIPTION_BILLING_ROLES = ["owner", "super_admin"];

async function requireBusinessUser(request, roles = SUBSCRIPTION_READ_ROLES) {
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

  if (!user.tenantId) {
    return {
      ok: false,
      response: json(
        {
          error: "Business account is required.",
        },
        403,
      ),
    };
  }

  if (!roles.includes(user.role)) {
    return {
      ok: false,
      response: json(
        {
          error: "Business owner access required.",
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
   GET CURRENT SUBSCRIPTION
========================================================= */

async function getCurrentSubscription(tenantId) {
  const db = getDb();

  const result = await db.query(
    `
      SELECT
        s.id,
        s."tenantId" AS "tenantId",
        s."planId" AS "planId",
        s.status,
        s.amount,
        s."startedAt" AS "startedAt",
        s."expiresAt" AS "expiresAt",
        s."autoRenew" AS "autoRenew",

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
        AND s.status = 'active'

      ORDER BY s."createdAt" DESC

      LIMIT 1
    `,
    [tenantId],
  );

  return result.rows[0] || null;
}

/* =========================================================
   GET PENDING PAYMENT REQUEST
========================================================= */

async function getPendingPaymentRequest(tenantId) {
  const db = getDb();

  const result = await db.query(
    `
      SELECT
        r.id,
        r."tenantId" AS "tenantId",
        r."planId" AS "planId",
        r.amount,
        r."upiTransactionId" AS "upiTransactionId",
        r."paymentScreenshot" AS "paymentScreenshot",
        r.status,
        r."adminNote" AS "adminNote",
        r."submittedAt" AS "submittedAt",
        r."reviewedAt" AS "reviewedAt",

        p.name AS "planName",
        p.slug AS "planSlug"

      FROM subscription_payment_requests r

      INNER JOIN subscription_plans p
        ON p.id = r."planId"

      WHERE r."tenantId" = $1
        AND r.status = 'pending'

      ORDER BY r."submittedAt" DESC

      LIMIT 1
    `,
    [tenantId],
  );

  return result.rows[0] || null;
}

/* =========================================================
   GET PAYMENT HISTORY
========================================================= */

async function getPaymentHistory(tenantId) {
  const db = getDb();

  const result = await db.query(
    `
      SELECT
        r.id,
        r."tenantId" AS "tenantId",
        r."planId" AS "planId",
        r.amount,
        r."upiTransactionId" AS "upiTransactionId",
        r."paymentScreenshot" AS "paymentScreenshot",
        r.status,
        r."adminNote" AS "adminNote",
        r."submittedAt" AS "submittedAt",
        r."reviewedAt" AS "reviewedAt",

        p.name AS "planName",
        p.slug AS "planSlug"

      FROM subscription_payment_requests r

      INNER JOIN subscription_plans p
        ON p.id = r."planId"

      WHERE r."tenantId" = $1

      ORDER BY r."submittedAt" DESC

      LIMIT 20
    `,
    [tenantId],
  );

  return result.rows;
}

/* =========================================================
   GET AVAILABLE PLANS
========================================================= */

async function getAvailablePlans() {
  const db = getDb();

  const result = await db.query(
    `
      SELECT
        id,
        name,
        slug,
        price,
        "durationDays" AS "durationDays",
        description,
        features,
        active,
        "createdAt" AS "createdAt"

      FROM subscription_plans

      WHERE active = true

      ORDER BY
        price ASC,
        "createdAt" ASC
    `,
  );

  return result.rows;
}

/* =========================================================
   LOAD PLAN
========================================================= */

async function getPlan(planId) {
  const db = getDb();

  const result = await db.query(
    `
      SELECT
        id,
        name,
        slug,
        price,
        "durationDays" AS "durationDays",
        description,
        features,
        active

      FROM subscription_plans

      WHERE id = $1

      LIMIT 1
    `,
    [planId],
  );

  return result.rows[0] || null;
}

/* =========================================================
   ACTIVATE PLAN
========================================================= */

async function activatePlan(tenantId, plan) {
  const db = getDb();

  const startedAt = new Date();

  const durationDays =
    Number(plan.durationDays) > 0 ? Number(plan.durationDays) : 365;

  const expiresAt = new Date(startedAt);

  expiresAt.setDate(expiresAt.getDate() + durationDays);

  const tenantResult = await db.query(
    `
      UPDATE tenants
      SET
        "subscriptionPlan" = $1,
        "subscriptionStatus" = 'active',
        "subscriptionStartedAt" = $2,
        "subscriptionExpiresAt" = $3,
        "subscriptionAutoRenew" = false

      WHERE id = $4

      RETURNING
        id,
        "subscriptionPlan" AS "subscriptionPlan",
        "subscriptionStatus" AS "subscriptionStatus",
        "subscriptionStartedAt" AS "subscriptionStartedAt",
        "subscriptionExpiresAt" AS "subscriptionExpiresAt",
        "subscriptionAutoRenew" AS "subscriptionAutoRenew"
    `,
    [plan.id, startedAt.toISOString(), expiresAt.toISOString(), tenantId],
  );

  if (!tenantResult.rows[0]) {
    return null;
  }

  return {
    ...tenantResult.rows[0],

    planId: plan.id,
    planName: plan.name,
    planSlug: plan.slug,
    planDescription: plan.description,
    features: plan.features,
    price: Number(plan.price || 0),
    durationDays,
  };
}

/* =========================================================
   GET
========================================================= */

export async function GET(request) {
  try {
    await ensureSchema();

    const auth = await requireBusinessUser(request);

    if (!auth.ok) {
      return auth.response;
    }

    const tenantId = auth.user.tenantId;

    const url = new URL(request.url);

    const action = url.searchParams.get("action") || "overview";

    /*
     * Payment requests / history / referral validation are billing
     * matters — owner (or platform super_admin) only.
     */
    if (
      [
        "pending-payment",
        "payment-history",
        "validate-referral",
      ].includes(action) &&
      !SUBSCRIPTION_BILLING_ROLES.includes(auth.user.role)
    ) {
      return json({ error: "Business owner access required." }, 403);
    }

    /* =====================================================
       PLANS
    ===================================================== */

    if (action === "plans") {
      const plans = await getAvailablePlans();

      return json({
        plans,
      });
    }

    /* =====================================================
       FEATURES MARKETPLACE

       Catalog with per-tenant activation state (Activated/Manage
       vs Request), annual pricing, expiry and payment details,
       plus the tenant's open payment request so features already
       paid for read as "awaiting approval" rather than "buy again".
    ===================================================== */

    if (action === "features") {
      const [pendingKeys, request] = await Promise.all([
        getPendingFeatureKeys(tenantId),
        getTenantFeatureRequest(tenantId),
      ]);

      const features = await getTenantFeatureStates(tenantId, pendingKeys);

      return json({ features, pendingRequest: request });
    }

    /* =====================================================
       CURRENT SUBSCRIPTION
    ===================================================== */

    if (action === "current") {
      const subscription = await getCurrentSubscription(tenantId);

      return json({
        subscription,
      });
    }

    /* =====================================================
       PENDING PAYMENT
    ===================================================== */

    if (action === "pending-payment") {
      const paymentRequest = await getPendingPaymentRequest(tenantId);

      return json({
        paymentRequest,
      });
    }

    /* =====================================================
       PAYMENT HISTORY
    ===================================================== */

    if (action === "payment-history") {
      const payments = await getPaymentHistory(tenantId);

      return json({
        payments,
      });
    }

    /* =====================================================
       OVERVIEW
    ===================================================== */

    if (action === "overview") {
      const [subscription, plans, pendingPayment, payments] = await Promise.all(
        [
          getCurrentSubscription(tenantId),
          getAvailablePlans(),
          /* Billing details are only fetched for owner/super_admin. */
          SUBSCRIPTION_BILLING_ROLES.includes(auth.user.role)
            ? getPendingPaymentRequest(tenantId)
            : Promise.resolve(null),
          SUBSCRIPTION_BILLING_ROLES.includes(auth.user.role)
            ? getPaymentHistory(tenantId)
            : Promise.resolve([]),
        ],
      );

      /*
       * Storefront Pro — the tenant's paid-base-plan entitlement,
       * derived from the effective subscription (a lapsed paid plan
       * downgrades to free). Every paid-vs-free client check reads
       * this one value.
       */
      const storefrontPro = await tenantHasStorefrontPro(tenantId);

      return json({
        subscription,
        plans,
        pendingPayment,
        payments,
        storefrontPro,
      });
    }

    /*
     * Two callers: the plan checkout prices one plan, and the Features
     * page prices the bundle sitting in the feature cart. Either way the
     * amount is recomputed here from the server's own catalog — the
     * client only says WHAT is being bought, never what it costs.
     */
    if (action === "validate-referral") {
      const code = url.searchParams.get("code");

      const featureKeys = String(url.searchParams.get("featureKeys") || "")
        .split(",")
        .map((key) => String(key || "").trim())
        .filter(Boolean);

      if (featureKeys.length) {
        const priced = await getFeatureBundlePrice(featureKeys);

        if (!priced.ok) {
          return json({ error: priced.error }, 400);
        }

        const discount = await getReferralDiscount(code, priced.amount);

        if (!discount) {
          return json({ error: "Invalid or expired referral code." }, 400);
        }

        return json({ baseAmount: priced.amount, discount });
      }

      const planId = url.searchParams.get("planId");
      const plan = await getPlan(planId);

      if (!plan || !plan.active) {
        return json({ error: "Subscription plan not found." }, 404);
      }

      const discount = await getReferralDiscount(code, plan.price);

      if (!discount) {
        return json({ error: "Invalid or expired referral code." }, 400);
      }

      return json({ planPrice: Number(plan.price), discount });
    }

    /* =====================================================
       UNKNOWN ACTION
    ===================================================== */

    return json(
      {
        error: "Unknown subscription action.",
        availableActions: [
          "overview",
          "plans",
          "current",
          "pending-payment",
          "payment-history",
        ],
      },
      400,
    );
  } catch (error) {
    console.error("BUSINESS SUBSCRIPTION GET ERROR:", error);

    return json(
      {
        error: error?.message || "Unable to load subscription information.",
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

    /*
     * All mutations — plan activation, feature payment requests,
     * feature deactivation, payment submission — remain owner-only
     * (super_admin included, matching the rest of the dashboard's
     * owner checks). Submitting a feature payment spends real money, so
     * it belongs with the other billing actions.
     */
    const auth = await requireBusinessUser(request, SUBSCRIPTION_BILLING_ROLES);

    if (!auth.ok) {
      return auth.response;
    }

    const tenantId = auth.user.tenantId;

    if (!tenantId) {
      return json(
        {
          error: "Business account is required.",
        },
        403,
      );
    }

    const body = await request.json();

    const {
      action,
      planId,
      upiTransactionId,
      paymentScreenshot,
      paymentRequestId,
      referralCode,
    } = body;

    /* =====================================================
       FEATURE PAYMENT REQUESTS

       Body: { action: "request-feature" | "deactivate-feature",
               featureKeys?, upiTransactionId?, paymentScreenshot? }

       There is deliberately no instant self-serve activation. A
       feature only switches on once a platform admin confirms the
       payment, so the tenant's job here is to submit proof, not to
       grant themselves access. The old "activate-feature" action is
       refused by name below so a stale client gets a real
       explanation instead of a silent no-op.
    ===================================================== */

    if (action === "request-feature") {
      /*
       * The referral code is optional. When present it is re-priced
       * server-side inside createFeatureRequest against the catalog
       * total — a stale or forged client discount cannot survive it.
       */
      const result = await createFeatureRequest({
        tenantId,
        featureKeys: body.featureKeys,
        upiTransactionId: body.upiTransactionId,
        paymentScreenshot: body.paymentScreenshot,
        referralCode: body.referralCode,
      });

      if (!result.ok) {
        return json({ error: result.error, request: result.request || null }, 400);
      }

      logTenantActivity({
        tenantId,
        actorId: auth.user.id,
        actorName: auth.user.name || null,
        eventType: "feature_requested",
        pagePath: "/business/features",
        detail: {
          featureKeys: Array.isArray(body.featureKeys) ? body.featureKeys : [],
          referralCode: result.request?.referralCode || null,
          discountAmount: Number(result.request?.discountAmount || 0),
        },
      });

      return json({
        success: true,
        message:
          "Payment submitted. Your features switch on as soon as our team confirms it.",
        request: result.request,
      });
    }

    if (action === "activate-feature") {
      return json(
        {
          error:
            "Features are switched on after payment is confirmed. Submit a payment request instead.",
        },
        400,
      );
    }

    if (action === "deactivate-feature") {
      const featureKey = String(body.featureKey || "");

      /*
       * Storefront Pro rides the paid base plan, so "turn off" goes
       * through its own path: the entitlement row is materialised (or
       * flipped) to deactivated and the tenant reads as free from then
       * on, while the paid subscription stays on record for their
       * payment history. Paying for a plan again reactivates it.
       */
      const result =
        featureKey === STOREFRONT_PRO_KEY
          ? await deactivateStorefrontPro(tenantId)
          : await deactivateFeature(tenantId, featureKey);

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      logTenantActivity({
        tenantId,
        actorId: auth.user.id,
        actorName: auth.user.name || null,
        eventType: "feature_deactivated",
        pagePath: "/business/features",
        detail: { key: featureKey },
      });

      return json({ success: true });
    }

    if (!action) {
      return json(
        {
          error: "Subscription action is required.",
        },
        400,
      );
    }

    const db = getDb();

    /* =====================================================
       ACTIVATE FREE PLAN
    ===================================================== */

    if (action === "activate-free") {
      if (!planId) {
        return json(
          {
            error: "planId is required.",
          },
          400,
        );
      }

      const plan = await getPlan(planId);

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
            error: "This subscription plan is no longer available.",
          },
          400,
        );
      }

      if (Number(plan.price) > 0) {
        return json(
          {
            error: "This is a paid plan. Please submit the payment request.",
          },
          400,
        );
      }

      const subscription = await activatePlan(tenantId, plan);

      if (!subscription) {
        return json(
          {
            error: "Business account not found.",
          },
          404,
        );
      }

      logTenantActivity({
        tenantId,
        actorId: auth.user.id,
        actorName: auth.user.name || null,
        eventType: "free_plan_activated",
        pagePath: "/business/features",
        detail: { planId: plan.id, planName: plan.name },
      });

      return json(
        {
          success: true,

          message: `${plan.name} activated successfully.`,

          subscription,
        },
        200,
      );
    }

    /* =====================================================
       SUBMIT PAYMENT
    ===================================================== */

    if (action === "submit-payment") {
      if (!planId) {
        return json(
          {
            error: "planId is required.",
          },
          400,
        );
      }

      const plan = await getPlan(planId);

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
            error: "This subscription plan is no longer available.",
          },
          400,
        );
      }

      /* ===================================================
         FREE PLAN
      =================================================== */

      if (Number(plan.price) <= 0) {
        const subscription = await activatePlan(tenantId, plan);

        if (!subscription) {
          return json(
            {
              error: "Business account not found.",
            },
            404,
          );
        }

        logTenantActivity({
          tenantId,
          actorId: auth.user.id,
          actorName: auth.user.name || null,
          eventType: "free_plan_activated",
          pagePath: "/business/features",
          detail: { planId: plan.id, planName: plan.name },
        });

        return json(
          {
            success: true,

            message: `${plan.name} activated successfully.`,

            subscription,
          },
          200,
        );
      }

      /* ===================================================
         PAID PLAN
      =================================================== */

      const cleanPaymentScreenshot =
        paymentScreenshot && String(paymentScreenshot).trim()
          ? String(paymentScreenshot).trim()
          : "";

      if (!String(upiTransactionId || "").trim() && !cleanPaymentScreenshot) {
        return json(
          {
            error: "Add a UTR / transaction ID or upload payment evidence.",
          },
          400,
        );
      }

      const cleanTransactionId = String(upiTransactionId).trim();

      /* ===================================================
         CHECK EXISTING PENDING PAYMENT
      =================================================== */

      const pendingResult = await db.query(
        `
          SELECT
            id,
            "tenantId" AS "tenantId",
            "planId" AS "planId",
            amount,
            status,
            "submittedAt" AS "submittedAt"

          FROM subscription_payment_requests

          WHERE "tenantId" = $1
            AND status = 'pending'

          ORDER BY "submittedAt" DESC

          LIMIT 1
        `,
        [tenantId],
      );

      if (pendingResult.rows[0]) {
        return json(
          {
            error: "You already have a payment request waiting for approval.",

            paymentRequest: pendingResult.rows[0],
          },
          400,
        );
      }

      /* ===================================================
         DUPLICATE UTR
      =================================================== */

      if (cleanTransactionId) {
        const duplicateTransaction = await db.query(
          `
              SELECT
                id,
                "tenantId" AS "tenantId",
                "planId" AS "planId",
                amount,
                status,
                "submittedAt" AS "submittedAt"

              FROM subscription_payment_requests

              WHERE LOWER("upiTransactionId") = LOWER($1)

              LIMIT 1
            `,
          [cleanTransactionId],
        );

        if (duplicateTransaction.rows[0]) {
          return json(
            {
              error: "This UPI transaction ID has already been submitted.",

              paymentRequest: duplicateTransaction.rows[0],
            },
            400,
          );
        }
      }

      /* ===================================================
         NEVER TRUST FRONTEND AMOUNT
      =================================================== */

      const amount = Number(plan.price);

      if (!Number.isFinite(amount) || amount <= 0) {
        return json(
          {
            error: "Invalid subscription plan price.",
          },
          400,
        );
      }

      const referral = referralCode
        ? await getReferralDiscount(referralCode, amount, db)
        : null;

      if (referralCode && !referral) {
        return json({ error: "Invalid or expired referral code." }, 400);
      }

      const finalAmount = referral?.amount ?? amount;

      /* ===================================================
         PAYMENT SCREENSHOT
      =================================================== */

      const screenshot = cleanPaymentScreenshot || null;

      /* ===================================================
         CREATE PAYMENT REQUEST
      =================================================== */

      const paymentRequestIdValue = crypto.randomUUID();

      const submittedAt = new Date().toISOString();

      const result = await db.query(
        `
          INSERT INTO subscription_payment_requests (
            id,
            "tenantId",
            "planId",
            amount,
            "referralCode",
            "discountAmount",
            "upiTransactionId",
            "paymentScreenshot",
            status,
            "adminNote",
            "submittedAt",
            "reviewedAt",
            "reviewedBy"
          )

          VALUES (
            $1,
            $2,
            $3,
            $4,
            $5,
            $6,
            $7,
            $8,
            'pending',
            NULL,
            $9,
            NULL,
            NULL
          )

          RETURNING
            id,
            "tenantId" AS "tenantId",
            "planId" AS "planId",
            amount,
            "upiTransactionId" AS "upiTransactionId",
            "paymentScreenshot" AS "paymentScreenshot",
            status,
            "adminNote" AS "adminNote",
            "submittedAt" AS "submittedAt",
            "reviewedAt" AS "reviewedAt"
        `,
        [
          paymentRequestIdValue,
          tenantId,
          plan.id,
          finalAmount,
          referral?.code || null,
          referral?.discountAmount || 0,
          cleanTransactionId,
          screenshot,
          submittedAt,
        ],
      );

      if (referral) {
        await recordReferralUse(referral.code, db);
      }

      logTenantActivity({
        tenantId,
        actorId: auth.user.id,
        actorName: auth.user.name || null,
        eventType: "payment_submitted",
        pagePath: "/business/features",
        detail: {
          planId: plan.id,
          planName: plan.name,
          amount: finalAmount,
        },
      });

      return json(
        {
          success: true,

          message:
            "Payment submitted successfully. Your subscription will be activated after payment verification.",

          paymentRequest: {
            ...result.rows[0],

            planName: plan.name,
            planSlug: plan.slug,
            originalAmount: amount,
            discountAmount: referral?.discountAmount || 0,
          },
        },
        201,
      );
    }

    /* =====================================================
       CANCEL PAYMENT
    ===================================================== */

    if (action === "cancel-payment") {
      if (!paymentRequestId) {
        return json(
          {
            error: "paymentRequestId is required.",
          },
          400,
        );
      }

      const result = await db.query(
        `
          DELETE FROM subscription_payment_requests

          WHERE id = $1
            AND "tenantId" = $2
            AND status = 'pending'

          RETURNING
            id,
            "tenantId" AS "tenantId",
            "planId" AS "planId",
            amount,
            status
        `,
        [paymentRequestId, tenantId],
      );

      if (!result.rows[0]) {
        return json(
          {
            error:
              "Payment request not found or it can no longer be cancelled.",
          },
          404,
        );
      }

      return json({
        success: true,

        paymentRequest: result.rows[0],
      });
    }

    /* =====================================================
       UNKNOWN ACTION
    ===================================================== */

    return json(
      {
        error: "Unknown subscription POST action.",

        availableActions: [
          "activate-free",
          "submit-payment",
          "cancel-payment",
          "request-feature",
          "deactivate-feature",
        ],
      },
      400,
    );
  } catch (error) {
    console.error("BUSINESS SUBSCRIPTION POST ERROR:", error);

    return json(
      {
        error: error?.message || "Unable to process subscription request.",
      },
      500,
    );
  }
}
