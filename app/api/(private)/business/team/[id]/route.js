import { getDb, ensureSchema } from "@/lib/core/mongodb";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import {
  DEFAULT_STAFF_PERMISSIONS,
  sanitizePermissions,
} from "@/lib/auth/permissions";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

const EDITABLE_ROLES = ["staff", "manager"];

/* Owner-only AND feature-gated - see the note in team/route.js. */
const TEAM_OWNER_ROLES = ["owner", "super_admin"];

/**
 * PATCH /api/business/team/:id - update a staff or manager member
 * (name, email, phone, permissions, role, active flag, outlet, responsibility).
 */
export async function PATCH(request, { params }) {
  const { user, error } = await requireModule(
    request,
    "teams",
    null,
    "read",
    TEAM_OWNER_ROLES,
  );

  if (error) return error;

  try {
    const db = getDb();

    const { id } = await params;

    if (id === user.userId) {
      return err("You cannot edit your own account here", 400);
    }

    const body = await request.json();
    const invalid = refuseBody(privateBodies.teamMember, body);
    if (invalid) return invalid;

    /* Fetch the target member once (editable roles only). */
    const { rows: targets } = await db.query(
      `
        SELECT id, role, permissions
        FROM users
        WHERE id = $1 AND "tenantId" = $2 AND role IN ('staff', 'manager')
        LIMIT 1
      `,
      [id, user.tenantId],
    );

    const target = targets[0];

    if (!target) {
      return err("Member not found", 404);
    }

    const setParts = [];

    const values = [];

    let index = 1;

    if (body.name !== undefined) {
      const name = String(body.name || "").trim();

      if (!name) return err("Name cannot be empty", 400);

      setParts.push(`"name"=$${index++}`);
      values.push(name);
    }

    if (body.email !== undefined) {
      setParts.push(`"email"=$${index++}`);
      values.push(String(body.email || "").trim() || null);
    }

    if (body.outletId !== undefined) {
      const outletId = String(body.outletId || "").trim() || null;

      if (outletId) {
        const { rows: outlet } = await db.query(
          `
            SELECT id FROM outlets
            WHERE id = $1 AND "tenantId" = $2
            LIMIT 1
          `,
          [outletId, user.tenantId],
        );

        if (!outlet.length) {
          return err("Outlet not found", 400);
        }
      }

      setParts.push(`"outletId"=$${index++}`);
      values.push(outletId);
    }

    if (body.responsibility !== undefined) {
      setParts.push(`"responsibility"=$${index++}`);
      values.push(String(body.responsibility || "").trim() || null);
    }

    if (body.commissionRate !== undefined) {
      const raw = body.commissionRate;
      const rate = raw === null || raw === "" ? null : Number(raw);

      if (rate !== null && (!Number.isFinite(rate) || rate < 0 || rate > 100)) {
        return err("Commission must be between 0 and 100 percent", 400);
      }

      setParts.push(`"commissionRate"=$${index++}`);
      values.push(rate);
    }

    if (body.managerCommissionRate !== undefined) {
      const raw = body.managerCommissionRate;
      const rate = raw === null || raw === "" ? null : Number(raw);

      if (rate !== null && (!Number.isFinite(rate) || rate < 0 || rate > 100)) {
        return err("Manager commission must be between 0 and 100 percent", 400);
      }

      setParts.push(`"managerCommissionRate"=$${index++}`);
      values.push(rate);
    }

    if (body.phone !== undefined) {
      const phone = String(body.phone || "").trim();

      if (phone) {
        setParts.push(`"phone"=$${index++}`);
        values.push(phone);
      }
    }

    let nextRole = target.role;

    if (body.role !== undefined) {
      const role = String(body.role || "").trim().toLowerCase();

      if (!EDITABLE_ROLES.includes(role)) {
        return err("Role must be staff or manager", 400);
      }

      nextRole = role;

      if (role !== target.role) {
        setParts.push(`"role"=$${index++}`);
        values.push(role);
      }
    }

    /*
     * Permissions:
     *  - managers always store an empty grant list (full access by role)
     *  - explicit grants are sanitized (read implied)
     *  - demotion to staff with no explicit grants keeps existing grants,
     *    falling back to the default when the member has none.
     */
    if (body.permissions !== undefined || nextRole === "manager") {
      const permissions =
        nextRole === "manager"
          ? []
          : sanitizePermissions(body.permissions);

      setParts.push(`"permissions"=$${index++}::jsonb`);
      values.push(JSON.stringify(permissions));
    } else if (nextRole === "staff" && target.role === "manager") {
      /* Demotion: keep existing grants if any, else the default set. */
      const existing = Array.isArray(target.permissions)
        ? target.permissions
        : [];

      const permissions = existing.length
        ? existing
        : [...DEFAULT_STAFF_PERMISSIONS];

      setParts.push(`"permissions"=$${index++}::jsonb`);
      values.push(JSON.stringify(permissions));
    }

    if (body.isActive !== undefined) {
      setParts.push(`"isActive"=$${index++}`);
      values.push(Boolean(body.isActive));
    }

    if (!setParts.length) {
      return err("Nothing to update", 400);
    }

    values.push(id, user.tenantId);

    const { rows } = await db.query(
      `
        UPDATE users
        SET ${setParts.join(", ")}
        WHERE id = $${values.length - 1}
          AND "tenantId" = $${values.length}
          AND role IN ('staff', 'manager')
        RETURNING id, name, email, phone, role, permissions, "isActive",
                  "outletId", responsibility, "commissionRate", "managerCommissionRate"
      `,
      values,
    );

    if (!rows[0]) {
      return err("Member not found", 404);
    }

    return json({ success: true, member: rows[0] });
  } catch (e) {
    console.error("Team update error:", e);
    return err("Failed to update member", 500);
  }
}

/**
 * DELETE /api/business/team/:id - permanently remove a staff or
 * manager account.
 *
 * Prefer PATCH isActive=false when history should stay attached to a
 * login; DELETE is for mistakes (wrong number etc). Shifts and
 * attendance cascade away with the account.
 */
export async function DELETE(request, { params }) {
  const { user, error } = await requireModule(
    request,
    "teams",
    null,
    "read",
    TEAM_OWNER_ROLES,
  );

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const { id } = await params;

    if (id === user.userId) {
      return err("You cannot delete your own account", 400);
    }

    const { rows } = await db.query(
      `
        DELETE FROM users
        WHERE id = $1
          AND "tenantId" = $2
          AND role IN ('staff', 'manager')
        RETURNING id
      `,
      [id, user.tenantId],
    );

    if (!rows[0]) {
      return err("Member not found", 404);
    }

    return json({ success: true });
  } catch (e) {
    console.error("Team delete error:", e);
    return err("Failed to remove member", 500);
  }
}