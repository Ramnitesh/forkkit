/*
 * Store users (the platform team is in team.js). Platform admin actions, called
 * from app/api/(private)/platform/route.js after it has checked the permission.
 * A handler returns nothing when the action is not one of its own.
 */
import { randomInt } from "node:crypto";
import { normalizePhone } from "@/lib/core/phone";
import { clearLoginPinFailures, hashLoginPin, LOGIN_PIN_LENGTH } from "@/lib/auth/login-pin";
import { isPlatformSuperAdmin } from "@/lib/platform/platform-permissions";
import { json } from "@/api/_lib/platform/shared";

/*
 * Platform admins sign in by phone code, so editing or deleting one is as good
 * as holding their account: a full-access admin only. The Users section alone
 * covers store users.
 */
async function isProtectedAdmin(db, actor, userId) {
  if (isPlatformSuperAdmin(actor)) return false;

  const { rows } = await db.query(
    `SELECT 1 FROM users WHERE id = $1 AND role = 'admin' AND "tenantId" IS NULL`,
    [userId],
  );

  return rows.length > 0;
}

export async function usersGet(context) {
  const { db, action } = context;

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
}

export async function usersPost(context) {
  const { action } = context;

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
}

export async function usersPut(context) {
  const { body, db, action, userId, tenantId } = context;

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
     * A new platform admin with no saved permissions gets full access, so only
     * a full-access admin may make one or change an existing one's role.
     */
    const makesAdmin = role === "admin" && !isPlatformSuperAdmin(context.auth.user);

    if (makesAdmin || (await isProtectedAdmin(db, context.auth.user, userId))) {
      return json(
        { error: "Only a full-access admin can add or change a platform admin." },
        403,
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
     GENERATE LOGIN PIN
     A new random PIN replaces any existing one and lifts a lockout. It is
     returned once, for the admin to pass on; only its hash is stored.
   ===================================================== */

  if (action === "generate-user-pin") {
    const { userId } = body;

    if (!userId) return json({ error: "userId is required." }, 400);

    if (await isProtectedAdmin(db, context.auth.user, userId)) {
      return json({ error: "Only a full-access admin can change a platform admin's PIN." }, 403);
    }

    const pin = String(randomInt(0, 10 ** LOGIN_PIN_LENGTH)).padStart(LOGIN_PIN_LENGTH, "0");
    const { rowCount } = await db.query(`UPDATE users SET "loginPinHash" = $1 WHERE id = $2`, [
      hashLoginPin(pin),
      userId,
    ]);

    if (!rowCount) return json({ error: "User not found." }, 404);

    await clearLoginPinFailures(db, "users", userId);

    return json({ success: true, pin });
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

    if (await isProtectedAdmin(db, context.auth.user, userId)) {
      return json({ error: "Only a full-access admin can edit a platform admin." }, 403);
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

}

export async function usersDelete(context) {
  const { auth, db, action, userId, tenantId } = context;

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

    if (await isProtectedAdmin(db, auth.user, userId)) {
      return json({ error: "Only a full-access admin can delete a platform admin." }, 403);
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
}
