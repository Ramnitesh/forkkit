import { ensureSchema, getDb } from "@/lib/mongodb";

import { json } from "@/api/_lib/helpers";
import { requireAuth } from "@/api/_lib/auth";
import { getTenantById } from "@/api/_lib/tenant";

/** GET /api/business/me — authenticated user + business profile. */
export async function GET(request) {
  const { user, error } = await requireAuth(request);

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();
    const { rows } = await db.query(
      `
        SELECT id, "tenantId", email, name, phone, role
        FROM users
        WHERE id = $1
        LIMIT 1
      `,
      [user.userId],
    );

    const loggedInUser = rows[0];

    if (!loggedInUser) {
      return json({ error: "User not found" }, 404);
    }

    const tenant = await getTenantById(db, loggedInUser.tenantId);

    if (!tenant) {
      return json({ error: "Business not found" }, 404);
    }

    return json({
      user: loggedInUser,
      business: tenant,
      tenant,
    });
  } catch (error) {
    console.error("Business profile error:", error);
    return json({ error: "Failed to load business profile" }, 500);
  }
}