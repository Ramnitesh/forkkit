import { extractToken, isBusinessApiToken, verifyToken } from "@/lib/auth/auth";
import {
  BUSINESS_SESSION_COOKIE,
  clearSessionCookie,
  isSameOrigin,
  setSessionCookie,
} from "@/lib/auth/session-cookies.mjs";
import { err, json } from "@/api/_lib/helpers";

/**
 * POST moves a token the browser still holds in localStorage into the cookie,
 * so nobody has to sign in again. The token keeps its original expiry.
 */
export async function POST(request) {
  if (!isSameOrigin(request)) return err("forbidden", 403);

  const token = extractToken(request);
  const payload = verifyToken(token);

  if (!isBusinessApiToken(payload)) return err("unauthorized", 401);

  return setSessionCookie(json({ success: true }), BUSINESS_SESSION_COOKIE, token, payload.exp);
}

/** Sign out. Only the server can remove an HttpOnly cookie. */
export async function DELETE(request) {
  if (!isSameOrigin(request)) return err("forbidden", 403);

  return clearSessionCookie(json({ success: true }), BUSINESS_SESSION_COOKIE);
}
