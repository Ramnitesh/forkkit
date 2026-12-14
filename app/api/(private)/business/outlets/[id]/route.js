import { getDb, ensureSchema } from "@/lib/core/mongodb";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { getOutletById, getOutletAllowance } from "@/lib/business/outlets";
import { normalizePhone } from "@/lib/core/phone";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * PATCH /api/business/outlets/[id] - update outlet details.
 *
 * Editable: name, slug, address, phone, businessHours, isActive, orderIndex.
 * Deactivation is allowed on any plan; deletion only on unlimited plans
 * (see DELETE) so a Business-plan tenant keeps their one outlet.
 */
export async function PATCH(request, ctx) {
  const { user, error } = await requirePermission(request, "outlets", "edit");

  if (error) return error;

  try {
    const db = getDb();

    const { id } = await ctx.params;

    const allowance = await getOutletAllowance(user.tenantId);

    if (!allowance.allowed) {
      return err("Upgrade your plan to manage outlets", 403);
    }

    const existing = await getOutletById(user.tenantId, id);

    if (!existing) {
      return err("Outlet not found", 404);
    }

    const body = await request.json();
    const invalid = refuseBody(privateBodies.outlet, body);
    if (invalid) return invalid;

    const setParts = [];
    const values = [];
    let index = 1;

    const push = (column, value) => {
      setParts.push(`"${column}"=$${index++}`);
      values.push(value);
    };

    if (body.name !== undefined) {
      const name = String(body.name || "").trim();

      if (!name) {
        return err("Outlet name cannot be empty", 400);
      }

      push("name", name);
    }

    if (body.slug !== undefined) {
      const slug = String(body.slug || "")
        .trim()
        .toLowerCase();

      if (slug) {
        if (!/^[a-z0-9-]{1,40}$/.test(slug)) {
          return err(
            "Slug can only contain lowercase letters, numbers and dashes",
            400,
          );
        }

        const { rows: clash } = await db.query(
          `
            SELECT 1 FROM outlets
            WHERE "tenantId" = $1 AND slug = $2 AND id <> $3
            LIMIT 1
          `,
          [user.tenantId, slug, id],
        );

        if (clash.length) {
          return err("An outlet with that slug already exists", 409);
        }
      }

      push("slug", slug || null);
    }

    if (body.address !== undefined) {
      push("address", String(body.address || "").trim() || null);
    }

    if (body.phone !== undefined) {
      const phone = body.phone ? normalizePhone(body.phone) : null;

      if (body.phone && !phone) {
        return err("Enter a valid outlet phone number", 400);
      }

      push("phone", phone);
    }

    if (body.businessHours !== undefined) {
      push(
        "businessHours",
        body.businessHours && typeof body.businessHours === "object"
          ? JSON.stringify(body.businessHours)
          : null,
      );
    }

    if (body.isActive !== undefined) {
      push("isActive", Boolean(body.isActive));
    }

    if (body.orderIndex !== undefined) {
      push("orderIndex", Math.max(0, Math.trunc(Number(body.orderIndex || 0))));
    }

    if (!setParts.length) {
      return err("Nothing to update", 400);
    }

    const { rows: updated } = await db.query(
      `
        UPDATE outlets
        SET ${setParts.join(", ")}
        WHERE id = $${index} AND "tenantId" = $${index + 1}
        RETURNING *
      `,
      [...values, id, user.tenantId],
    );

    if (!updated[0]) {
      return err("Outlet not found", 404);
    }

    return json({ success: true, outlet: updated[0] });
  } catch (e) {
    console.error("Outlet update error:", e);
    return err("Failed to update outlet", 500);
  }
}

/**
 * DELETE /api/business/outlets/[id].
 *
 * Unlimited (Growth) plans hard-delete; limited plans (Business = 1)
 * only deactivate, so they never lose their single outlet slot.
 */
export async function DELETE(request, ctx) {
  const { user, error } = await requirePermission(request, "outlets", "delete");

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const { id } = await ctx.params;

    const allowance = await getOutletAllowance(user.tenantId);

    if (!allowance.allowed) {
      return err("Upgrade your plan to manage outlets", 403);
    }

    const existing = await getOutletById(user.tenantId, id);

    if (!existing) {
      return err("Outlet not found", 404);
    }

    if (allowance.limit !== null) {
      /*
       * Limited plan - deactivate instead of deleting.
       */
      await db.query(
        `
          UPDATE outlets
          SET "isActive" = false
          WHERE id = $1 AND "tenantId" = $2
        `,
        [id, user.tenantId],
      );

      return json({ success: true, deactivated: true });
    }

    await db.query(
      `
        DELETE FROM outlets
        WHERE id = $1 AND "tenantId" = $2
      `,
      [id, user.tenantId],
    );

    return json({ success: true, deactivated: false });
  } catch (e) {
    console.error("Outlet delete error:", e);
    return err("Failed to delete outlet", 500);
  }
}
