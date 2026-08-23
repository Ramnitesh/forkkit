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
   GET AUTHENTICATED USER
========================================================= */
async function getAuthenticatedUser(request) {
  try {
    const token = extractToken(request);

    const payload = verifyToken(token);

    if (!payload) {
      return null;
    }

    const db = getDb();

    const result = await db.query(
      `
        SELECT
          id,
          tenantId,
          email,
          name,
          role
        FROM users
        WHERE id = $1
        LIMIT 1
      `,
      [payload.userId],
    );

    return result.rows[0] || null;
  } catch (error) {
    console.error("PLATFORM AUTH ERROR:", error);

    return null;
  }
}

/* =========================================================
   REQUIRE PLATFORM BUSINESS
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

  /*
   * Platform admin should not belong to a restaurant.
   */
  if (user.tenantId) {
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

async function getTenantSubscription(tenantId) {
  const db = getDb();

  const result = await db.query(
    `
      SELECT
        s.id,
        s.tenantId,
        s.planId,
        s.status,
        s.amount,
        s.startedAt,
        s.expiresAt,
        s.autoRenew,

        p.name AS planName,
        p.slug AS planSlug,
        p.price AS planPrice,
        p.durationDays,
        p.description AS planDescription,
        p.features AS planFeatures

      FROM subscriptions s

      INNER JOIN subscription_plans p
        ON p.id = s.planId

      WHERE s.tenantId = $1

      ORDER BY s.createdAt DESC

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

  const subscriptionId = crypto.randomUUID();

  const now = new Date().toISOString();

  await db.query(
    `
      INSERT INTO subscriptions (
        id,
        tenantId,
        planId,
        status,
        amount,
        startedAt,
        expiresAt,
        autoRenew,
        createdAt
      )
      VALUES (
        $1,
        $2,
        'plan_free',
        'active',
        0,
        $3,
        NULL,
        false,
        $3
      )
    `,
    [subscriptionId, tenantId, now],
  );

  await db.query(
    `
      UPDATE tenants
      SET subscriptionId = $1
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

  const planResult = await db.query(
    `
        SELECT *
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

  /*
   * Free = no expiry.
   * Paid = durationDays from plan.
   */
  if (plan.durationDays) {
    expiresAt = new Date(startedAt);

    expiresAt.setDate(expiresAt.getDate() + Number(plan.durationDays));
  }

  const startedAtText = startedAt.toISOString();

  const expiresAtText = expiresAt ? expiresAt.toISOString() : null;

  /*
   * Previous active subscription
   * remains in history.
   */
  await db.query(
    `
      UPDATE subscriptions
      SET status = 'replaced'
      WHERE tenantId = $1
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
        tenantId,
        planId,
        status,
        amount,
        startedAt,
        expiresAt,
        autoRenew,
        createdAt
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

  /*
   * Update current subscription.
   */
  await db.query(
    `
      UPDATE tenants
      SET subscriptionId = $1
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
       CURRENT BUSINESS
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
              expiresAt IS NULL
              OR expiresAt::timestamp > NOW()
            )
        `),

        db.query(`
          SELECT COUNT(*)::integer AS count
          FROM subscriptions s
          INNER JOIN subscription_plans p
            ON p.id = s.planId
          WHERE s.status = 'active'
            AND p.slug = 'free'
        `),

        db.query(`
          SELECT COUNT(*)::integer AS count
          FROM subscriptions
          WHERE status = 'active'
            AND expiresAt IS NOT NULL
            AND expiresAt::timestamp <= NOW()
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
          tenants: tenantsResult.rows[0].count,

          users: usersResult.rows[0].count,

          activeSubscriptions: activeResult.rows[0].count,

          freeTenants: freeResult.rows[0].count,

          expiredSubscriptions: expiredResult.rows[0].count,

          revenue: revenueResult.rows[0].total,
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
            durationDays,
            description,
            features,
            active,
            createdAt
          FROM subscription_plans
          ORDER BY price ASC
        `);

      return json({
        plans: result.rows,
      });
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
            t.subscriptionId,

            s.status AS subscriptionStatus,
            s.amount AS subscriptionAmount,
            s.startedAt AS subscriptionStartedAt,
            s.expiresAt AS subscriptionExpiresAt,

            p.id AS planId,
            p.name AS planName,
            p.slug AS planSlug

          FROM tenants t

          LEFT JOIN subscriptions s
            ON s.id = t.subscriptionId

          LEFT JOIN subscription_plans p
            ON p.id = s.planId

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
              role
            FROM users
            WHERE tenantId = $1
            ORDER BY name ASC NULLS LAST
          `,
        [tenantId],
      );

      const subscriptionsResult = await db.query(
        `
            SELECT
              s.*,
              p.name AS planName,
              p.slug AS planSlug
            FROM subscriptions s
            INNER JOIN subscription_plans p
              ON p.id = s.planId
            WHERE s.tenantId = $1
            ORDER BY s.createdAt DESC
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
       USERS
    ===================================================== */

    if (action === "users") {
      const result = await db.query(`
          SELECT
            u.id,
            u.email,
            u.name,
            u.role,
            u.tenantId,

            t.name AS tenantName,
            t.slug AS tenantSlug

          FROM users u

          LEFT JOIN tenants t
            ON t.id = u.tenantId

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
            s.tenantId,
            s.planId,
            s.status,
            s.amount,
            s.startedAt,
            s.expiresAt,
            s.autoRenew,

            t.name AS tenantName,
            t.slug AS tenantSlug,

            p.name AS planName,
            p.slug AS planSlug,
            p.price AS planPrice

          FROM subscriptions s

          INNER JOIN tenants t
            ON t.id = s.tenantId

          INNER JOIN subscription_plans p
            ON p.id = s.planId

          ORDER BY
            s.createdAt DESC
        `);

      return json({
        subscriptions: result.rows,
      });
    }

    /* =====================================================
       UNKNOWN ACTION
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
          "users",
          "subscriptions",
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
       CREATE PLATFORM BUSINESS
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
       UNKNOWN ACTION
    ===================================================== */

    return json(
      {
        error: "Unknown platform POST action.",
        availableActions: ["create-free-subscription"],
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

    const { action, tenantId, planId } = body;

    const db = getDb();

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
       * Platform admin must remain tenant-less.
       */
      if (role === "admin") {
        await db.query(
          `
            UPDATE users
            SET
              role = 'admin',
              tenantId = NULL
            WHERE id = $1
          `,
          [userId],
        );
      } else {
        /*
         * Owner must belong to a tenant.
         *
         * Require tenantId from request.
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
              tenantId = $1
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
              tenantId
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
      const { planId, price, description, features, active } = body;

      if (!planId) {
        return json(
          {
            error: "planId is required.",
          },
          400,
        );
      }

      const result = await db.query(
        `
            UPDATE subscription_plans
            SET
              price = COALESCE(
                $1,
                price
              ),

              description = COALESCE(
                $2,
                description
              ),

              features = COALESCE(
                $3::jsonb,
                features
              ),

              active = COALESCE(
                $4,
                active
              )

            WHERE id = $5

            RETURNING *
          `,
        [
          price !== undefined ? Number(price) : null,

          description !== undefined ? description : null,

          features !== undefined ? JSON.stringify(features) : null,

          active !== undefined ? Boolean(active) : null,

          planId,
        ],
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

    return json(
      {
        error: "Unknown platform PUT action.",
        availableActions: [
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

    const { action, userId, tenantId } = body;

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

      /*
       * Prevent admin from deleting itself.
       */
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
            RETURNING id, email, name, role, tenantId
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
            RETURNING id, slug, name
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

      /*
       * Because categories, products and orders
       * use ON DELETE CASCADE on tenantId,
       * their data will also be removed.
       */

      return json({
        success: true,
        tenant: result.rows[0],
      });
    }

    return json(
      {
        error: "Unknown platform DELETE action.",
        availableActions: ["delete-user", "delete-tenant"],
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
