import { NextResponse } from "next/server";

import { signToken, verifyToken } from "@/lib/auth/auth";
import { getPartnerAccountById } from "@/lib/partner/partners";
import { PARTNER_SESSION_COOKIE, sessionToken } from "@/lib/auth/session-cookies.mjs";
import { err } from "./helpers";

/**
 * Shared auth helpers for the partner portal API.
 *
 * Partner tokens use the same HS256 JWT format as business and customer
 * tokens (lib/auth/auth.js), but carry role "partner", a `scope` claim, and a
 * partnerId. They are deliberately NOT interchangeable with any other
 * session: a partner cannot reach a merchant route (role mismatch), a
 * customer cannot reach a partner route (scope mismatch), and a platform
 * admin token has neither claim.
 *
 * Status is re-read from the live row on every request, so an account
 * that is suspended - or whose application is still pending - is refused
 * on the very next call, with no token blocklist and no forced logout.
 */

export const PARTNER_TOKEN_SCOPE = "partner";

export function signPartnerToken(account) {
  return signToken({
    role: "partner",
    scope: PARTNER_TOKEN_SCOPE,
    partnerId: account.id,
    accountType: account.accountType,
    name: account.name || null,
    phone: account.phone || "",
    referralCode: account.referralCode || null,
  });
}

/**
 * Verify the request carries an active partner session.
 *
 * `allowedTypes` narrows to specific account types (e.g. team management
 * is ["partner", "manager"]).
 *
 * Returns `{ account }` on success or `{ error }` (a ready-to-send
 * NextResponse) on failure.
 */
export async function requirePartner(request, allowedTypes = null) {
  const { token, refused } = sessionToken(request, PARTNER_SESSION_COOKIE);

  if (refused) return { error: err("forbidden", 403) };

  const payload = verifyToken(token);

  if (!payload || payload.scope !== PARTNER_TOKEN_SCOPE || !payload.partnerId) {
    return { error: err("unauthorized", 401) };
  }

  const account = await getPartnerAccountById(payload.partnerId);

  if (!account) {
    return { error: err("unauthorized", 401) };
  }

  if (account.status !== "active") {
    const message =
      account.status === "pending_approval"
        ? "Your partner application is still pending approval."
        : account.status === "suspended"
          ? "Your partner account has been suspended."
          : "Your partner account is not active.";

    return {
      error: NextResponse.json(
        { error: message, code: "partner_inactive", status: account.status },
        { status: 403 },
      ),
    };
  }

  if (Array.isArray(allowedTypes) && !allowedTypes.includes(account.accountType)) {
    return { error: err("forbidden", 403) };
  }

  return { account };
}
