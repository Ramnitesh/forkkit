import { extractToken, verifyToken } from "@/lib/auth/auth";
import {
  clearSessionCookie,
  isSameOrigin,
  PARTNER_SESSION_COOKIE,
  setSessionCookie,
} from "@/lib/auth/session-cookies.mjs";
import { err, json } from "@/api/_lib/helpers";
import { PARTNER_TOKEN_SCOPE } from "@/api/_lib/partner-auth";

/**
 * POST moves a token the browser still holds in localStorage into the cookie,
 * so nobody has to sign in again. The token keeps its original expiry.
 */
export async function POST(request) {
  if (!isSameOrigin(request)) return err("forbidden", 403);

  const token = extractToken(request);
  const payload = verifyToken(token);

  if (!payload || payload.scope !== PARTNER_TOKEN_SCOPE || !payload.partnerId) {
    return err("unauthorized", 401);
  }

  return setSessionCookie(json({ success: true }), PARTNER_SESSION_COOKIE, token, payload.exp);
}

/** Sign out. Only the server can remove an HttpOnly cookie. */
export async function DELETE(request) {
  if (!isSameOrigin(request)) return err("forbidden", 403);

  return clearSessionCookie(json({ success: true }), PARTNER_SESSION_COOKIE);
}
