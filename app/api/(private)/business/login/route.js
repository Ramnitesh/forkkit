import { getDb, ensureSchema } from "@/lib/mongodb";
import { signToken } from "@/lib/auth";

import { json, err } from "@/api/_lib/helpers";
import { verifyPhoneAccessToken } from "@/api/_lib/auth";
import { getTenantById } from "@/api/_lib/tenant";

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
        role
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

  const token = signToken({
    userId: user.id,
    tenantId: user.tenantId,
    role: user.role,
    email: user.email || "",
    name: user.name,
    phone: user.phone || "",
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
    },

    business: tenant,

    tenant,

    redirect: "/business",
  });
}