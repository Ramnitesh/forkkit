import { NextResponse } from "next/server";

import { signToken, verifyToken } from "@/lib/auth/auth";
import { customerSessionToken } from "@/lib/auth/session-cookies.mjs";
import { getTenantAccess, tenantSuspendedError } from "@/lib/auth/tenant-access";
import { err } from "./helpers";

/**
 * Shared auth helpers for customer (storefront) API routes.
 *
 * Customer tokens use the same HS256 JWT format as business tokens
 * (lib/auth/auth.js) but carry role "customer", a customerId claim, and are
 * scoped to exactly one tenant via tenantId + tenantSlug.
 */

export function signCustomerToken(customer, tenant) {
  return signToken({
    role: "customer",
    customerId: customer.id,
    tenantId: customer.tenantId,
    tenantSlug: tenant?.slug || null,
    /* Used by the coupon share message so a customer invites friends to
       their own store by name. Tokens minted before this claim existed
       simply fall back to a generic name. */
    tenantName: tenant?.name || null,
    phone: customer.phone,
    name: customer.name || null,
  });
}

/**
 * Verifies the request token is a valid customer token.
 *
 * Pass expectedTenantId to enforce that the token belongs to the tenant
 * whose resource is being accessed.
 *
 * A customer of a suspended store is refused too - the storefront is
 * closed, so their session has nothing to act on.
 *
 * Returns `{ customer }` payload on success or `{ error }` (a
 * ready-to-send NextResponse) on failure.
 */
export async function requireCustomer(request, expectedTenantId = null) {
  const { token, refused } = customerSessionToken(request);

  if (refused) return { error: err("forbidden", 403) };

  const payload = verifyToken(token);

  if (!payload || payload.role !== "customer" || !payload.customerId) {
    return { error: err("unauthorized", 401) };
  }

  if (expectedTenantId && payload.tenantId !== expectedTenantId) {
    return { error: err("forbidden", 403) };
  }

  if (payload.tenantId) {
    const access = await getTenantAccess(payload.tenantId);

    if (access.status === "suspended") {
      return {
        error: NextResponse.json(tenantSuspendedError(access), { status: 403 }),
      };
    }
  }

  return { customer: payload };
}
