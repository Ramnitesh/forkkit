import { getDb, ensureSchema } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requireAuth, BUSINESS_WRITE_ROLES } from "@/api/_lib/auth";
import { normalizePhone } from "@/lib/phone";

/** PUT /api/business/user - update the authenticated user's profile. */
export async function PUT(request) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

  if (error) return error;

  const body = await request.json();

  const name =
    body.name !== undefined ? String(body.name || "").trim() : undefined;

  const phone =
    body.phone !== undefined ? normalizePhone(body.phone) : undefined;

  const email =
    body.email !== undefined ? String(body.email || "").trim() : undefined;

  if (name !== undefined && !name) {
    return err("Name is required", 400);
  }

  if (phone !== undefined && !phone) {
    return err("Enter a valid personal phone number", 400);
  }

  const setParts = [];
  const values = [];
  let index = 1;

  if (name !== undefined) {
    setParts.push(`"name"=$${index++}`);
    values.push(name);
  }

  if (phone !== undefined) {
    setParts.push(`"phone"=$${index++}`);
    values.push(phone);
  }

  if (email !== undefined) {
    setParts.push(`"email"=$${index++}`);
    values.push(email);
  }

  if (!setParts.length) {
    return err("Nothing to update", 400);
  }

  values.push(user.userId);

  await db.query(
    `
      UPDATE users
      SET ${setParts.join(", ")}
      WHERE id=$${index}
    `,
    values,
  );

  const { rows } = await db.query(
    `
      SELECT
        id,
        "tenantId",
        email,
        name,
        phone,
        role,
        "partnerAccountId"
      FROM users
      WHERE id=$1
    `,
    [user.userId],
  );

  return json({
    success: true,
    user: rows[0],
  });
}
