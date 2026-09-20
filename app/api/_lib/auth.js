import { extractToken, verifyToken } from "@/lib/auth";
import { toE164 } from "@/lib/supabase";
import { err } from "./helpers";

/**
 * Shared authentication helpers for private API routes.
 * (Previously duplicated across app/api/[[...path]]/route.js and the
 * business/platform route files.)
 */

export const BUSINESS_WRITE_ROLES = ["owner", "manager", "super_admin"];

export const BUSINESS_ADMIN_ROLES = ["owner", "manager", "super_admin"];

/**
 * Verifies the request token and optionally enforces a role list.
 *
 * Returns `{ user }` on success or `{ error }` (a ready-to-send
 * NextResponse) on failure.
 */
export async function requireAuth(request, roles = null) {
  const token = extractToken(request);
  const payload = verifyToken(token);

  if (!payload) {
    return {
      error: err("unauthorized", 401),
    };
  }

  if (roles && !roles.includes(payload.role)) {
    return {
      error: err("forbidden", 403),
    };
  }

  return {
    user: payload,
  };
}

/**
 * Verifies a Supabase-issued phone-verification access token and confirms it
 * belongs to the expected phone number.
 */
export async function verifyPhoneAccessToken(accessToken, expectedPhone) {
  if (!accessToken) throw new Error("Phone verification is required");

  const supabaseUrl = process.env.SUPABASE_URL;

  if (!supabaseUrl)
    throw new Error("Supabase authentication is not configured");

  const supabaseKey =
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;

  const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: supabaseKey,
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const user = await response.json();

  if (!response.ok || !user.phone) {
    throw new Error("Invalid phone verification");
  }

  const expectedE164 = toE164(expectedPhone);

  if (user.phone !== expectedE164 && `+${user.phone}` !== expectedE164) {
    throw new Error("Phone verification does not match");
  }

  return user;
}