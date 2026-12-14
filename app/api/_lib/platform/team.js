/*
 * The platform team: admin accounts and the sections each can open. Platform
 * admin actions, called from app/api/(private)/platform/route.js after it has
 * checked the permission. A handler returns nothing when the action is not one
 * of its own.
 *
 * An empty permission list means full access (see lib/platform/platform-permissions.js),
 * so only a full-access admin may save one, and nobody can hand out a section
 * they cannot open themselves.
 */
import crypto from "node:crypto";
import { normalizePhone, phoneLookupValues } from "@/lib/core/phone";
import { isPlatformSuperAdmin, normalizePlatformPermissions } from "@/lib/platform/platform-permissions";
import { json } from "@/api/_lib/platform/shared";

const TEAM_COLUMNS = `
  id, name, phone, role, "tenantId", "platformPermissions",
  "isActive" IS NOT FALSE AS "isActive"
`;

export async function teamGet(context) {
  const { db, action } = context;

  if (action === "platform-team") {
    const result = await db.query(`
      SELECT ${TEAM_COLUMNS}
      FROM users
      WHERE role = 'admin' AND "tenantId" IS NULL
      ORDER BY name ASC NULLS LAST
    `);

    return json({ users: result.rows });
  }
}

export async function teamPost(context) {
  const { body, auth, db, action } = context;

  if (action === "create-platform-user") {
    const name = String(body.name ?? "").trim();

    if (!name) {
      return json({ error: "Name is required." }, 400);
    }

    const phone = normalizePhone(body.phone);

    if (!phone) {
      return json({ error: "A valid phone number is required." }, 400);
    }

    const access = readPermissions(auth.user, body.platformPermissions ?? []);

    if (access.error) {
      return json({ error: access.error }, access.status);
    }

    if (await phoneTaken(db, phone)) {
      return json({ error: "A team member already uses this phone number." }, 409);
    }

    const result = await db.query(
      `
        INSERT INTO users (id, name, phone, role, "tenantId", "platformPermissions", "isActive", "createdAt")
        VALUES ($1, $2, $3, 'admin', NULL, $4::jsonb, true, $5)
        RETURNING ${TEAM_COLUMNS}
      `,
      [crypto.randomUUID(), name, phone, JSON.stringify(access.permissions), new Date().toISOString()],
    );

    return json({ success: true, user: result.rows[0] });
  }
}

export async function teamPut(context) {
  const { body, auth, db, action } = context;

  if (action !== "update-platform-user") return;

  const { userId, name, phone, platformPermissions, isActive } = body;

  if (!userId) {
    return json({ error: "userId is required." }, 400);
  }

  /* Team actions never touch a store's users. */
  const { rows } = await db.query(
    `SELECT ${TEAM_COLUMNS} FROM users WHERE id = $1 AND role = 'admin' AND "tenantId" IS NULL`,
    [userId],
  );
  const member = rows[0];

  if (!member) {
    return json({ error: "Team member not found." }, 404);
  }

  if (isPlatformSuperAdmin(member) && !isPlatformSuperAdmin(auth.user)) {
    return json({ error: "Only a full-access admin can change a full-access admin." }, 403);
  }

  const fields = [];
  const values = [];
  const set = (column, value, cast = "") => {
    values.push(value);
    fields.push(`${column} = $${values.length}${cast}`);
  };

  if (name !== undefined) {
    if (!String(name).trim()) {
      return json({ error: "Name is required." }, 400);
    }
    set("name", String(name).trim());
  }

  if (phone !== undefined) {
    const cleanPhone = normalizePhone(phone);

    if (!cleanPhone) {
      return json({ error: "A valid phone number is required." }, 400);
    }

    if (await phoneTaken(db, cleanPhone, userId)) {
      return json({ error: "A team member already uses this phone number." }, 409);
    }
    set("phone", cleanPhone);
  }

  if (platformPermissions !== undefined) {
    const access = readPermissions(auth.user, platformPermissions);

    if (access.error) {
      return json({ error: access.error }, access.status);
    }
    set('"platformPermissions"', JSON.stringify(access.permissions), "::jsonb");
  }

  if (isActive !== undefined) {
    if (typeof isActive !== "boolean") {
      return json({ error: "isActive must be true or false." }, 400);
    }

    if (!isActive && userId === auth.user.id) {
      return json({ error: "You cannot disable your own platform admin account." }, 400);
    }
    set('"isActive"', isActive);
  }

  if (!fields.length) {
    return json({ error: "Nothing to update." }, 400);
  }

  values.push(userId);

  const result = await db.query(
    `UPDATE users SET ${fields.join(", ")} WHERE id = $${values.length} RETURNING ${TEAM_COLUMNS}`,
    values,
  );

  return json({ success: true, user: result.rows[0] });
}

/* The permission list to save, or why `actor` may not save it. */
function readPermissions(actor, input) {
  if (!Array.isArray(input)) {
    return { status: 400, error: "platformPermissions must be a list." };
  }

  const permissions = normalizePlatformPermissions(input);

  /* Unknown keys are dropped; dropping them all must not grant everything. */
  if (input.length > 0 && permissions.length === 0) {
    return { status: 400, error: "No known platform permission was chosen." };
  }

  const allowed =
    isPlatformSuperAdmin(actor) ||
    (permissions.length > 0 && permissions.every((key) => actor.platformPermissions.includes(key)));

  return allowed
    ? { permissions }
    : { status: 403, error: "You can only give access that you have yourself." };
}

async function phoneTaken(db, phone, exceptId = null) {
  const { rows } = await db.query(
    `
      SELECT 1 FROM users
      WHERE role = 'admin' AND "tenantId" IS NULL
        AND phone = ANY($1::text[])
        AND id IS DISTINCT FROM $2::text
      LIMIT 1
    `,
    [phoneLookupValues(phone), exceptId],
  );

  return rows.length > 0;
}
