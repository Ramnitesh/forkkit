import { NextResponse } from "next/server";

import { isBusinessApiToken, verifyToken } from "@/lib/auth/auth";
import { businessSessionToken } from "@/lib/auth/session-cookies.mjs";
import { getDb } from "@/lib/core/mongodb";
import { toE164 } from "@/lib/core/supabase";
import { tokenHasPermission, hasPermission } from "@/lib/auth/permissions";
import { MODULES } from "@/lib/business/modules";
import { getTenantEnabledModules } from "@/lib/growth/wallet";
import { getTenantAccess, tenantSuspendedError } from "@/lib/auth/tenant-access";
import { err } from "./helpers";

/**
 * Shared authentication helpers for private API routes.
 * (Previously duplicated across app/api/[[...path]]/route.js and the
 * business/platform route files.)
 */

export const BUSINESS_WRITE_ROLES = ["owner", "manager", "super_admin"];

export const BUSINESS_ADMIN_ROLES = ["owner", "manager", "super_admin"];

/**
 * The 403 every entry point returns for a suspended tenant, so the
 * dashboard, the storefront and the login form all show the same
 * reason. The distinct `error: "tenant_suspended"` code lets the UI
 * render a dedicated screen instead of a generic failure.
 */
export function suspendedResponse(access) {
  return {
    error: NextResponse.json(tenantSuspendedError(access), { status: 403 }),
  };
}

/**
 * Verifies the request token and optionally enforces a role list.
 *
 * Also enforces platform access: a token whose tenant has been
 * suspended is refused even though the JWT is still cryptographically
 * valid. The check reads the live tenants row, so a suspension takes
 * effect on the very next request from an already-logged-in session -
 * no token blocklist and no forced re-login needed.
 *
 * Platform admins carry no tenantId, so they skip this entirely.
 *
 * Returns `{ user }` on success or `{ error }` (a ready-to-send
 * NextResponse) on failure.
 */
export async function requireAuth(request, roles = null) {
  const { token, refused } = businessSessionToken(request);

  if (refused) return { error: err("forbidden", 403) };

  const payload = verifyToken(token);

  if (!isBusinessApiToken(payload)) {
    return {
      error: err("unauthorized", 401),
    };
  }

  let user = payload;

  if (roles && !roles.includes(payload.role)) {
    /* A token keeps the role it was issued with, so a member promoted since sign-in is refused here until they
       sign in again. Check the live role before saying no. */
    const liveRole = await liveTeamRole(payload);

    if (!liveRole || !roles.includes(liveRole)) {
      return {
        error: err("forbidden", 403),
      };
    }

    user = { ...payload, role: liveRole };
  }

  if (payload.tenantId) {
    const access = await getTenantAccess(payload.tenantId);

    if (access.status === "suspended") {
      return suspendedResponse(access);
    }
  }

  return {
    user,
  };
}

/* The current role of a staff or manager member, or null (other roles are never re-read). */
async function liveTeamRole(payload) {
  if (!payload.userId || !["staff", "manager"].includes(payload.role)) return null;

  try {
    const { rows } = await getDb().query(
      `SELECT role FROM users WHERE id = $1 AND "tenantId" = $2 AND "isActive" = true LIMIT 1`,
      [payload.userId, payload.tenantId],
    );

    return rows[0]?.role || null;
  } catch {
    return null;
  }
}

/**
 * Staff tokens snapshot permissions at login, so a grant made after
 * login isn't in the token until they sign in again. Re-check against
 * the live DB row before rejecting.
 *
 * `role` is part of the read even though the query filters by user id:
 * `hasPermission` resolves staff grants from the role first, so a row
 * with only `permissions` selected looks like an unknown role and every
 * live grant was rejected - the exact case this fallback exists for.
 */
async function staffHasLivePermission(payload, keys, action) {
  try {
    const db = getDb();

    const { rows } = await db.query(
      `SELECT role, permissions FROM users WHERE id = $1 LIMIT 1`,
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
  const { token, refused } = businessSessionToken(request);

  if (refused) return { error: err("forbidden", 403) };

  const payload = verifyToken(token);

  if (!payload) {
    return { error: err("unauthorized", 401) };
  }

  /* Platform access: refuse a suspended tenant's session. */
  if (payload.tenantId) {
    const access = await getTenantAccess(payload.tenantId);

    if (access.status === "suspended") {
      return suspendedResponse(access);
    }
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
        `forbidden - missing ${keys.join("/")}:${action} permission`,
        403,
      ),
    };
  }

  return { user: payload };
}

/**
 * Verifies the request token, an optional permission, AND a module gate.
 *
 * Returns `{ user }` when everything passes. When the tenant does not
 * have the feature active, returns `{ error, upgradeRequired }` so callers
 * can return the error directly (or deep-link to /business/features).
 *
 * Usage:
 *   const { user, error, upgradeRequired } = await requireModule(
 *     request,
 *     "inventory",
 *     "products",
 *   );
 *   if (error) return error;
 *
 * `roles` narrows the token check to specific roles and only applies when
 * no `permissionKey` is given - requirePermission resolves owner/manager/
 * super_admin implicitly, and a permission plus a role list is redundant.
 * It exists for routes that are owner-only AND feature-gated, where a bare
 * module check would otherwise admit any logged-in user.
 */
export async function requireModule(
  request,
  moduleKey,
  permissionKey = null,
  action = "read",
  roles = null,
) {
  const auth = permissionKey
    ? await requirePermission(request, permissionKey, action)
    : await requireAuth(request, roles);

  if (auth.error) return auth;

  const enabledModules = await getTenantEnabledModules(auth.user.tenantId);

  if (!enabledModules.includes(moduleKey)) {
    const label = MODULES[moduleKey]?.label || moduleKey;

    return {
      user: auth.user,
      upgradeRequired: moduleKey,
      error: err(`Enable the ${label} feature to continue`, 403),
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