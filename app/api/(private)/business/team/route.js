import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { normalizePhone, phoneLookupValues } from "@/lib/core/phone";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import {
  PERMISSION_KEYS,
  DEFAULT_STAFF_PERMISSIONS,
  sanitizePermissions,
} from "@/lib/auth/permissions";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * The whole Team & Staff area - this page and every tab on it - is one
 * paid feature, `teams`. Owner-only AND feature-gated, which is why it
 * needs the `roles` argument to requireModule rather than a permission.
 */
const TEAM_OWNER_ROLES = ["owner", "super_admin"];

/**
 * GET /api/business/team - list business users (owner/super_admin only).
 *
 * Includes the tenant's outlets so the Members tab can assign members
 * to an outlet.
 */
export async function GET(request) {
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

    const [members, outlets] = await Promise.all([
      db.query(
        `
          SELECT
            id, name, email, phone, role, permissions, "isActive",
            "outletId", responsibility, "commissionRate", "managerCommissionRate", "createdAt"
          FROM users
          WHERE "tenantId" = $1
          ORDER BY "createdAt" ASC
        `,
        [user.tenantId],
      ),
      db.query(
        `
          SELECT id, name
          FROM outlets
          WHERE "tenantId" = $1 AND "isActive" != false
          ORDER BY "orderIndex", name
        `,
        [user.tenantId],
      ),
    ]);

    return json({
      members: members.rows,
      outlets: outlets.rows,
      availablePermissions: PERMISSION_KEYS,
    });
  } catch (e) {
    console.error("Team list error:", e);
    return err("Failed to load team", 500);
  }
}

/**
 * POST /api/business/team - add a staff or manager account.
 *
 * The account is created directly (no self-signup). Everyone logs in
 * with phone + OTP via the normal business login.
 *
 * Body: {
 *   name, phone, role? ("staff" | "manager", default "staff"),
 *   email?, permissions?, outletId?, responsibility?, tempPassword?
 * }
 *
 * Managers implicitly hold full access, so their stored permissions are
 * kept empty; staff use the action-qualified grant list
 * (e.g. ["orders:read", "orders:create"]).
 */
export async function POST(request) {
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

    const body = await request.json();
    const invalid = refuseBody(privateBodies.teamMember, body);
    if (invalid) return invalid;

    const name = String(body.name || "").trim();

    const phone = normalizePhone(body.phone);

    const role = String(body.role || "staff")
      .trim()
      .toLowerCase();

    if (!["staff", "manager"].includes(role)) {
      return err("Role must be staff or manager", 400);
    }

    if (!name) {
      return err("Member name is required", 400);
    }

    if (!phone) {
      return err("Enter a valid phone number", 400);
    }

    const outletId = String(body.outletId || "").trim() || null;

    const responsibility = String(body.responsibility || "").trim() || null;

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

    const { rows: existing } = await db.query(
      `
        SELECT id FROM users WHERE phone = ANY($1::text[]) LIMIT 1
      `,
      [phoneLookupValues(body.phone)],
    );

    if (existing.length) {
      return err("This phone number already has an account", 409);
    }

    /*
     * Staff get the granted grants (read implied); managers store an
     * empty grant list and pass every action by role.
     */
    const permissions =
      role === "manager"
        ? []
        : body.permissions
          ? sanitizePermissions(body.permissions)
          : [...DEFAULT_STAFF_PERMISSIONS];

    const tempPassword = String(body.tempPassword || "").trim() || null;

    let passwordHash = null;

    if (tempPassword) {
      const { hashPassword } = await import("@/lib/auth/auth");

      passwordHash = hashPassword(tempPassword);
    }

    const id = uuid();

    await db.query(
      `
        INSERT INTO users (
          id, "tenantId", name, phone, email, role, permissions,
          "passwordHash", "isActive", "createdAt", "outletId", responsibility
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, true, $9, $10, $11)
      `,
      [
        id,
        user.tenantId,
        name,
        phone,
        String(body.email || "").trim() || null,
        role,
        JSON.stringify(permissions),
        passwordHash,
        new Date().toISOString(),
        outletId,
        responsibility,
      ],
    );

    return json(
      {
        success: true,
        member: {
          id,
          name,
          phone,
          email: String(body.email || "").trim() || null,
          role,
          permissions,
          isActive: true,
          outletId,
          responsibility,
        },
      },
      201,
    );
  } catch (e) {
    console.error("Team create error:", e);
    return err("Failed to add member", 500);
  }
}
