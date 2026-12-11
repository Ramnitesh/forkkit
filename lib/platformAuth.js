import { hasPlatformPermission } from "./platform-permissions.js";

/**
 * Platform admin authorization - the single implementation.
 *
 * A platform admin is a users row with role "admin" and no tenantId.
 * Optionally enforces a specific platform permission key.
 *
 * Returns `{ ok: true, user }` or `{ ok: false, status, error }`.
 */
export function requirePlatformAdmin(user, permission = null) {
  if (!user) {
    return {
      ok: false,
      status: 401,
      error: "Authentication required.",
    };
  }

  if (user.role !== "admin") {
    return {
      ok: false,
      status: 403,
      error: "Platform admin access required.",
    };
  }

  if (user.tenantId) {
    return {
      ok: false,
      status: 403,
      error: "Platform admin cannot belong to a tenant.",
    };
  }

  if (permission && !hasPlatformPermission(user, permission)) {
    return {
      ok: false,
      status: 403,
      error: "You do not have access to this platform section.",
    };
  }

  return {
    ok: true,
    user,
  };
}

