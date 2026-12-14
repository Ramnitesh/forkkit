import { extractToken, verifyToken } from "@/lib/auth/auth";
import {
  clearSessionCookie,
  customerSessionCookie,
  isSameOrigin,
  setSessionCookie,
} from "@/lib/auth/session-cookies.mjs";
import { err, json } from "@/api/_lib/helpers";

const storeSlug = (request) => {
  const slug = (request.headers.get("x-store-slug") || "").toLowerCase();
  return /^[\w-]{1,100}$/.test(slug) ? slug : null;
};

/**
 * POST moves a token the browser still holds in localStorage into the store's
 * cookie, so nobody has to sign in again. The token keeps its original expiry.
 */
export async function POST(request) {
  if (!isSameOrigin(request)) return err("forbidden", 403);

  const token = extractToken(request);
  const payload = verifyToken(token);
  const slug = storeSlug(request);
  const ownStore = !payload?.tenantSlug || payload.tenantSlug.toLowerCase() === slug;

  if (!slug || payload?.role !== "customer" || !payload.customerId || !ownStore) {
    return err("unauthorized", 401);
  }

  return setSessionCookie(json({ success: true }), customerSessionCookie(slug), token, payload.exp);
}

/** Sign out of one store. Only the server can remove an HttpOnly cookie. */
export async function DELETE(request) {
  if (!isSameOrigin(request)) return err("forbidden", 403);

  const slug = storeSlug(request);
  if (!slug) return err("Invalid request body", 400);

  return clearSessionCookie(json({ success: true }), customerSessionCookie(slug));
}
