import { getDb, ensureSchema } from "@/lib/mongodb";
import { signToken } from "@/lib/auth";

import { json, err } from "@/api/_lib/helpers";
import { verifyPhoneAccessToken } from "@/api/_lib/auth";
import { getTenantById } from "@/api/_lib/tenant";
import { STAFF_LOGIN_ROLES, getEffectivePermissions } from "@/lib/permissions";

/** POST /api/business/login — OTP-verified phone login for owners/admins. */
export async function POST(request) {
  const db = getDb();

  await ensureSchema();

  const { phone, accessToken } = await request.json();
  const cleanPhone = String(phone || "").replace(/\D/g, "");

  if (cleanPhone.length !== 10 || !accessToken) {
    return err("Verified phone number is required", 400);
  }

  try {
    await verifyPhoneAccessToken(accessToken, cleanPhone);
  } catch (verificationError) {
    return err(verificationError.message || "Phone verification failed", 401);
  }

  const { rows: userRows } = await db.query(
    `
      SELECT
        id,
        "tenantId",
        "passwordHash",
        name,
        phone,
        role,
        permissions,
        "isActive"
      FROM users
      WHERE phone = $1
      LIMIT 1
    `,
    [cleanPhone],
  );

  const user = userRows[0];

  if (!user) {
    return err("Invalid credentials", 401);
  }

  /*
   * Staff accounts are soft-disabled, not deleted.
   */
  if (user.isActive === false) {
    return err("This account has been deactivated. Contact the business owner.", 403);
  }

  if (!STAFF_LOGIN_ROLES.includes(user.role)) {
    return err("Invalid credentials", 401);
  }

  /*
   * Staff tokens carry their permission keys; roles with implicit
   * access get the full set for UI purposes.
   */
  const effectivePermissions = getEffectivePermissions(user);

  const token = signToken({
    userId: user.id,
    tenantId: user.tenantId,
    role: user.role,
    email: user.email || "",
    name: user.name,
    phone: user.phone || "",
    permissions: effectivePermissions,
  });

  /* PLATFORM ADMIN */

  if (user.role === "admin" && !user.tenantId) {
    return json({
      token,

      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone || "",
        role: user.role,
        tenantId: null,
      },

      tenant: null,

      redirect: "/platform",
    });
  }

  /* BUSINESS */

  const tenant = await getTenantById(db, user.tenantId);

  if (!tenant) {
    return err("Tenant not found", 404);
  }

  return json({
    token,

    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone || "",
      role: user.role,
      tenantId: user.tenantId,
      permissions: effectivePermissions,
    },

    business: tenant,

    tenant,

    redirect: "/business",
  });
}