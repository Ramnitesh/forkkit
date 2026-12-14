import { BUSINESS_SESSION_COOKIE, isSameOrigin, setSessionCookie } from "@/lib/auth/session-cookies.mjs";
import { NextResponse } from "next/server";

import { getDb } from "@/lib/core/mongodb";
import { BUSINESS_TOKEN_AUDIENCE, signToken, verifyToken } from "@/lib/auth/auth";
import { getTenantAccess, tenantSuspendedError } from "@/lib/auth/tenant-access";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { verifyPhoneAccessToken } from "@/api/_lib/auth";
import { getTenantById } from "@/api/_lib/tenant";
import {
  canLogin,
  isPlatformAdmin,
  getEffectivePermissions,
} from "@/lib/auth/permissions";
import { logTenantActivity } from "@/lib/platform/platform-analytics";
import { normalizePhone, phoneLookupValues } from "@/lib/core/phone";
import {
  clearLoginPinFailures,
  hashLoginPin,
  isLoginPinLocked,
  isValidLoginPin,
  recordLoginPinFailure,
  verifyLoginPin,
} from "@/lib/auth/login-pin";
import { publicBodies } from "@/lib/core/public-body-schemas.mjs";

/** POST /api/business/login - OTP setup/reset or phone-and-PIN sign-in. */
export async function POST(request) {
  const db = getDb();

  let body;

  try {
    body = await request.json();
  } catch {
    return err("Invalid request body", 400);
  }

  const invalid = refuseBody(publicBodies.businessLogin, body || {});
  if (invalid) return invalid;

  const { phone, accessToken, pin, setupPin = false } = body || {};
  const cleanPhone = normalizePhone(phone);
  const otpLogin = Boolean(accessToken);

  if (!cleanPhone) {
    return err("A valid phone number is required", 400);
  }

  if (otpLogin) {
    try {
      await verifyPhoneAccessToken(accessToken, cleanPhone);
    } catch (verificationError) {
      return err(verificationError.message || "Phone verification failed", 401);
    }
  } else if (!isValidLoginPin(pin)) {
    return err("Enter your 4-digit PIN", 400);
  }

  const { rows: userRows } = await db.query(
    `
      SELECT
        id,
        "tenantId",
        "passwordHash",
        "loginPinHash",
        "loginPinFailedAttempts",
        "loginPinLockedUntil",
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
    if (!otpLogin) return err("Invalid phone number or PIN", 401);

    /* The phone has already passed Supabase OTP verification. A new business
       still creates its PIN on this screen; the signed token carries only the
       PIN hash for signup to persist after the account is created. */
    if (pin === undefined) {
      return json({ needsSignup: true, phone: cleanPhone });
    }

    if (!isValidLoginPin(pin)) {
      return err("PIN must contain exactly 4 digits", 400);
    }

    return json({
      needsSignup: true,
      phone: cleanPhone,
      pinSetupToken: signToken(
        {
          purpose: "business_signup_pin",
          phone: cleanPhone,
          loginPinHash: hashLoginPin(pin),
        },
        60 * 60,
      ),
    });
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

  if (isPlatformAdmin(user)) {
    return err(
      "Use the platform administrator sign-in.",
      403,
      "platform_login_required",
    );
  }

  /* The platform role is denied above; only tenant business accounts sign in here. */
  if (!canLogin(user)) {
    return err("Invalid credentials", 401);
  }

  if (otpLogin) {
    if (setupPin || (!user.loginPinHash && pin === undefined)) {
      return json({ requiresPinSetup: true });
    }

    if (pin !== undefined) {
      if (!isValidLoginPin(pin)) {
        return err("PIN must contain exactly 4 digits", 400);
      }

      await db.query(
        `
          UPDATE users
          SET "loginPinHash" = $1,
              "loginPinFailedAttempts" = 0,
              "loginPinLockedUntil" = NULL
          WHERE id = $2
        `,
        [hashLoginPin(pin), user.id],
      );
    }
  } else {
    if (!user.loginPinHash) {
      return err("PIN not set. Sign in with OTP to create one.", 400, "pin_not_set");
    }

    if (isLoginPinLocked(user)) {
      return err("Too many incorrect PIN attempts. Try again in 15 minutes.", 429);
    }

    if (!verifyLoginPin(pin, user.loginPinHash)) {
      await recordLoginPinFailure(db, "users", user.id);
      return err("Invalid phone number or PIN", 401);
    }

    await clearLoginPinFailures(db, "users", user.id);
  }

  /*
   * Staff tokens carry their permission keys; roles with implicit
   * access get the full set for UI purposes.
   */
  const effectivePermissions = getEffectivePermissions(user);

  const token = signToken({
    aud: BUSINESS_TOKEN_AUDIENCE,
    userId: user.id,
    tenantId: user.tenantId,
    role: user.role,
    email: user.email || "",
    name: user.name,
    phone: user.phone || "",
    permissions: effectivePermissions,
  });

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

  const response = json({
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

  /* Not for a sign-in posted by another site, which would plant its account. */
  if (isSameOrigin(request)) {
    setSessionCookie(response, BUSINESS_SESSION_COOKIE, token, verifyToken(token).exp);
  }

  return response;
}
