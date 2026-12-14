/*
 * Stores: list, detail, edit, access and delete. Platform admin actions, called from
 * app/api/(private)/platform/route.js after it has checked the permission.
 * A handler returns nothing when the action is not one of its own.
 */
import { setTenantAccess, TENANT_STATUSES, DEFAULT_SUSPENSION_REASON } from "@/lib/auth/tenant-access";
import { logPlatformAction, PLATFORM_AUDIT_ACTIONS } from "@/lib/platform/platform-audit";
import { json } from "@/api/_lib/platform/shared";

export async function storesGet(context) {
  const { url, db, action, tenantId } = context;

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
}

export async function storesPut(context) {
  const { body, auth, db, action, tenantId } = context;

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
}

export async function storesDelete(context) {
  const { db, action, tenantId } = context;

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
}
