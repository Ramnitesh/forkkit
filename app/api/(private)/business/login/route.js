import { NextResponse } from "next/server";

import { getDb, ensureSchema } from "@/lib/mongodb";
import { signToken } from "@/lib/auth";
import { getTenantAccess, tenantSuspendedError } from "@/lib/tenant-access";

import { json, err } from "@/api/_lib/helpers";
import { verifyPhoneAccessToken } from "@/api/_lib/auth";
import { getTenantById } from "@/api/_lib/tenant";
import {
  canLogin,
  isPlatformAdmin,
  getEffectivePermissions,
} from "@/lib/permissions";
import { logTenantActivity } from "@/lib/platform-analytics";
import { normalizePhone, phoneLookupValues } from "@/lib/phone";

/** POST /api/business/login - OTP-verified phone login for owners/admins. */
export async function POST(request) {
  const db = getDb();

  await ensureSchema();

  const { phone, accessToken } = await request.json();
  const cleanPhone = normalizePhone(phone);

  if (!cleanPhone || !accessToken) {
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
      WHERE phone = ANY($1::text[])
      LIMIT 1
    `,
    [phoneLookupValues(phone)],
  );

  const user = userRows[0];

  if (!user) {
    /* The phone has already passed Supabase OTP verification. Let the client
       continue directly into business creation instead of exposing a
       confusing “not registered” error or asking for OTP again. */
    return json({ needsSignup: true, phone: cleanPhone });
  }

  /*
   * Staff accounts are soft-disabled, not deleted.
   */
  if (user.isActive === false) {
    return err(
      "This account has been deactivated. Contact the business owner.",
      403,
    );
  }

  /*
   * Role gate. A platform admin (role "admin", no tenant) is allowed
   * in here even though "admin" is not a STAFF_LOGIN_ROLE - it lands on
   * the /platform branch below instead of a business dashboard. Testing
   * STAFF_LOGIN_ROLES alone rejected every platform admin with
   * "Invalid credentials", which made that branch unreachable.
   */
  if (!canLogin(user)) {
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

  if (isPlatformAdmin(user)) {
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

  /*
   * Platform access control: a suspended business cannot sign in at
   * all. The reason is returned so the login form can explain why
   * rather than showing a bare error.
   */
  const access = await getTenantAccess(user.tenantId);

  if (access.status === "suspended") {
    return NextResponse.json(tenantSuspendedError(access), { status: 403 });
  }

  logTenantActivity({
    tenantId: user.tenantId,
    actorId: user.id,
    actorName: user.name || null,
    eventType: "login",
    pagePath: "/business/login",
  });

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
