export const BUSINESS_TOKEN_AUDIENCE = "business";
export const PLATFORM_TOKEN_AUDIENCE = "platform";

const NON_BUSINESS_ROLES = new Set(["admin", "customer", "partner"]);

export function isPlatformToken(payload) {
  return payload?.aud === PLATFORM_TOKEN_AUDIENCE;
}

export function isBusinessApiToken(payload) {
  if (!payload || typeof payload !== "object" || !payload.tenantId) {
    return false;
  }

  if (payload.aud === PLATFORM_TOKEN_AUDIENCE) return false;
  if (payload.aud !== undefined && payload.aud !== BUSINESS_TOKEN_AUDIENCE) {
    return false;
  }

  return !NON_BUSINESS_ROLES.has(payload.role);
}
