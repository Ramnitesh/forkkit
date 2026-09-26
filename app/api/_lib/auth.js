import { extractToken, verifyToken } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { toE164 } from "@/lib/supabase";
import { tokenHasPermission, hasPermission } from "@/lib/permissions";
import { MODULES } from "@/lib/modules";
import { getTenantEnabledModules, getTenantPlanSlug } from "@/lib/wallet";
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
 * Staff tokens snapshot permissions at login, so a grant made after
 * login isn't in the token until they sign in again. Re-check against
 * the live DB row before rejecting.
 */
async function staffHasLivePermission(payload, keys, action) {
  try {
    const db = getDb();

    const { rows } = await db.query(
      `SELECT permissions FROM users WHERE id = $1 LIMIT 1`,
      [payload.userId],
    );

    const user = rows[0];

    if (!user) return false;

    return keys.some((key) => hasPermission(user, key, action));
  } catch {
    return false;
  }
}

/**
 * Verifies the request token AND a module permission.
 *
 * Owners/managers/super_admins always pass; staff pass when their
 * token carries the grant for `permissionKey` + `action` (e.g. a staff
 * member with "orders:create" can POST orders but not delete them).
 * If the token doesn't carry the grant, the staff member's live DB
 * permissions are re-checked so recently-granted access works without
 * re-login. Accepts a single key or an array (any-of semantics) for
 * shared resources like uploads. Defaults to the read action.
 *
 * Returns `{ user }` or `{ error }`.
 */
export async function requirePermission(request, permissionKey, action = "read") {
  const token = extractToken(request);
  const payload = verifyToken(token);

  if (!payload) {
    return { error: err("unauthorized", 401) };
  }

  const keys = Array.isArray(permissionKey)
    ? permissionKey
    : [permissionKey];

  const allowed =
    keys.some((key) => tokenHasPermission(payload, key, action)) ||
    (await staffHasLivePermission(payload, keys, action));

  if (!allowed) {
    return {
      error: err(
        `forbidden — missing ${keys.join("/")}:${action} permission`,
        403,
      ),
    };
  }

  return { user: payload };
}

/**
 * Verifies the request token, an optional permission, AND a module gate.
 *
 * Returns `{ user }` when everything passes. When the tenant's plan does
 * not include the module, returns `{ error, upgradeRequired }` so callers
 * can return the error directly (or deep-link to /business/subscription).
 *
 * Usage:
 *   const { user, error, upgradeRequired } = await requireModule(
 *     request,
 *     "inventory",
 *     "products",
 *   );
 *   if (error) return error;
 */
export async function requireModule(
  request,
  moduleKey,
  permissionKey = null,
  action = "read",
) {
  const auth = permissionKey
    ? await requirePermission(request, permissionKey, action)
    : await requireAuth(request);

  if (auth.error) return auth;

  const enabledModules = await getTenantEnabledModules(auth.user.tenantId);

  if (!enabledModules.includes(moduleKey)) {
    const label = MODULES[moduleKey]?.label || moduleKey;

    return {
      user: auth.user,
      upgradeRequired: moduleKey,
      error: err(`Upgrade your plan to use ${label}`, 403),
    };
  }

  return auth;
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