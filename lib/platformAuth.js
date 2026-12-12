import { hasPlatformPermission } from "./platform-permissions.js";

/**
 * Platform admin authorization - the single implementation.
 *
 * A platform admin is a users row with role "admin" and no tenantId.
 * Optionally enforces a platform permission key or any key in a list.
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

  if (user.isActive === false) {
    return {
      ok: false,
      status: 403,
      error: "Platform admin account is disabled.",
    };
  }

  if (user.tenantId) {
    return {
      ok: false,
      status: 403,
      error: "Platform admin cannot belong to a tenant.",
    };
  }

  const hasPermission = Array.isArray(permission)
    ? permission.some((key) => hasPlatformPermission(user, key))
    : hasPlatformPermission(user, permission);

  if (permission && !hasPermission) {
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

