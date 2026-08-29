import { NextResponse } from "next/server";
import crypto from "crypto";

import { getDb, ensureSchema } from "@/lib/mongodb";
import { extractToken, verifyToken } from "@/lib/auth";

/* =========================================================
   HELPERS
========================================================= */

function json(data, status = 200) {
  return NextResponse.json(data, { status });
}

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
   REQUIRE BUSINESS OWNER
========================================================= */

async function requireBusinessOwner(request) {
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

  if (user.role !== "owner") {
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

    const auth = await requireBusinessOwner(request);

    if (!auth.ok) {
      return auth.response;
    }

    const tenantId = auth.user.tenantId;

    const url = new URL(request.url);

    const action = url.searchParams.get("action") || "overview";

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
          getPendingPaymentRequest(tenantId),
          getPaymentHistory(tenantId),
        ],
      );

      return json({
        subscription,
        plans,
        pendingPayment,
        payments,
      });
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

    const auth = await requireBusinessOwner(request);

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
    } = body;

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

      if (!upiTransactionId || !String(upiTransactionId).trim()) {
        return json(
          {
            error: "UPI transaction ID / UTR is required.",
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

            WHERE LOWER("upiTransactionId") =
                  LOWER($1)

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

      /* ===================================================
         PAYMENT SCREENSHOT
      =================================================== */

      const screenshot =
        paymentScreenshot && String(paymentScreenshot).trim()
          ? String(paymentScreenshot).trim()
          : null;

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
            'pending',
            NULL,
            $7,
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
          amount,
          cleanTransactionId,
          screenshot,
          submittedAt,
        ],
      );

      return json(
        {
          success: true,

          message:
            "Payment submitted successfully. Your subscription will be activated after payment verification.",

          paymentRequest: {
            ...result.rows[0],

            planName: plan.name,
            planSlug: plan.slug,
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

        availableActions: ["activate-free", "submit-payment", "cancel-payment"],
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
