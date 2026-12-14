import { verifyToken } from "@/lib/auth/auth";
import { isSameOrigin, PARTNER_SESSION_COOKIE, setSessionCookie } from "@/lib/auth/session-cookies.mjs";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { verifyPhoneAccessToken } from "@/api/_lib/auth";
import { signPartnerToken } from "@/api/_lib/partner-auth";
import { getDb } from "@/lib/core/mongodb";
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

/**
 * POST /api/partner/login - OTP setup/reset or phone-and-PIN sign-in.
 *
 * Same verification as the merchant dashboard, different destination:
 * a valid partner account gets a partner-scoped token and lands on
 * /partner. An application still awaiting approval is told so rather
 * than being handed a token that every partner route would reject.
 */
export async function POST(request) {
  let body;

  try {
    body = await request.json();
  } catch {
    return err("Invalid request body", 400);
  }

  const invalid = refuseBody(publicBodies.partnerLogin, body || {});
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

  const db = getDb();
  const { rows } = await db.query(
    `SELECT * FROM partner_accounts WHERE phone = ANY($1::text[]) LIMIT 1`,
    [phoneLookupValues(cleanPhone)],
  );
  const account = rows[0];

  if (!account) {
    if (!otpLogin) return err("Invalid phone number or PIN", 401);
    return err("No partner account exists for this number", 401);
  }

  if (account.status === "pending_approval") {
    return json(
      {
        error: "Your partner application is awaiting approval.",
        code: "partner_pending",
      },
      403,
    );
  }

  if (account.status === "suspended") {
    return json(
      {
        error: account.suspendedReason
          ? `Your partner account is suspended: ${account.suspendedReason}`
          : "Your partner account is suspended.",
        code: "partner_suspended",
      },
      403,
    );
  }

  if (account.status !== "active") {
    return err("This partner account is not active", 403);
  }

  if (otpLogin) {
    if (setupPin || (!account.loginPinHash && pin === undefined)) {
      return json({ requiresPinSetup: true });
    }

    if (pin !== undefined) {
      if (!isValidLoginPin(pin)) {
        return err("PIN must contain exactly 4 digits", 400);
      }

      await db.query(
        `
          UPDATE partner_accounts
          SET "loginPinHash" = $1,
              "loginPinFailedAttempts" = 0,
              "loginPinLockedUntil" = NULL,
              "updatedAt" = $2
          WHERE id = $3
        `,
        [hashLoginPin(pin), new Date().toISOString(), account.id],
      );
    }
  } else {
    if (!account.loginPinHash) {
      return err("PIN not set. Sign in with OTP to create one.", 400, "pin_not_set");
    }

    if (isLoginPinLocked(account)) {
      return err("Too many incorrect PIN attempts. Try again in 15 minutes.", 429);
    }

    if (!verifyLoginPin(pin, account.loginPinHash)) {
      await recordLoginPinFailure(db, "partner_accounts", account.id);
      return err("Invalid phone number or PIN", 401);
    }

    await clearLoginPinFailures(db, "partner_accounts", account.id);
  }

  const token = signPartnerToken(account);

  const response = json({
    token,
    account: {
      id: account.id,
      name: account.name,
      phone: account.phone,
      accountType: account.accountType,
      referralCode: account.referralCode,
      status: account.status,
    },
    redirect: "/partner",
  });

  /* Not for a sign-in posted by another site, which would plant its account. */
  if (isSameOrigin(request)) {
    setSessionCookie(response, PARTNER_SESSION_COOKIE, token, verifyToken(token).exp);
  }

  return response;
}
