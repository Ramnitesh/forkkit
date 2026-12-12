/*
 * Subscription plans and payment requests. Platform admin actions, called from
 * app/api/(private)/platform/route.js after it has checked the permission.
 * A handler returns nothing when the action is not one of its own.
 */
import crypto from "crypto";
import { json, isValidUUID } from "@/api/_lib/platform/shared";

export async function plansGet(context) {
  const { db, action, tenantId, planId } = context;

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
}

export async function plansPost(context) {
  const { body, db, action, planId } = context;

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
}

export async function plansPut(context) {
  const { request, body, auth, db, action, tenantId, planId } = context;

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
}

export async function plansDelete(context) {
  const { request, db, action, planId } = context;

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
}
