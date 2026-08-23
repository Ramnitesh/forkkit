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
  };
}
