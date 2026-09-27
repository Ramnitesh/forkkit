/**
 * Platform admin authorization — the single implementation.
 *
 * Previously copy-pasted in three places (the platform API route, the
 * tenant business-type route, and the /platform layout). This is the
 * one; import it rather than re-deriving the rules.
 *
 * A platform admin is a users row with role "admin" and no tenantId —
 * they sit above the tenant boundary rather than inside a business.
 *
 * Returns `{ ok: true, user }` or `{ ok: false, status, error }`.
 */
export function requirePlatformAdmin(user) {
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

  return {
    ok: true,
    user,
  };
}
