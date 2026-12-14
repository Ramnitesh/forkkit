import { getDb, ensureSchema } from "@/lib/core/mongodb";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireAuth, BUSINESS_WRITE_ROLES } from "@/api/_lib/auth";
import { normalizePhone } from "@/lib/core/phone";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/** PUT /api/business/user - update the authenticated user's profile. */
export async function PUT(request) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

  if (error) return error;

  const body = await request.json();
  const invalid = refuseBody(privateBodies.userProfile, body);
  if (invalid) return invalid;

  const name =
    body.name !== undefined ? String(body.name || "").trim() : undefined;

  const phone =
    body.phone !== undefined ? normalizePhone(body.phone) : undefined;

  let email =
    body.email !== undefined ? String(body.email || "").trim() : undefined;

  /* An empty email is "not provided", not a value to write: users.email has a
   * unique constraint and multiple phone-only accounts legitimately have no
   * email at all. */
  if (email === "") email = undefined;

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

  if (email !== undefined) {
    const { rows: taken } = await db.query(
      `
        SELECT id
        FROM users
        WHERE email=$1 AND id <> $2
        LIMIT 1
      `,
      [email, user.userId],
    );

    if (taken.length) {
      return err("This email is already in use", 409);
    }
  }

  values.push(user.userId);

  try {
    await db.query(
      `
        UPDATE users
        SET ${setParts.join(", ")}
        WHERE id=$${index}
      `,
      values,
    );
  } catch (updateError) {
    if (updateError?.code === "23505") {
      return err("This email is already in use", 409);
    }

    throw updateError;
  }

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
