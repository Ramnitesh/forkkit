import { extractToken, signToken, verifyToken } from "@/lib/auth";
import { err } from "./helpers";

/**
 * Shared auth helpers for customer (storefront) API routes.
 *
 * Customer tokens use the same HS256 JWT format as business tokens
 * (lib/auth.js) but carry role "customer", a customerId claim, and are
 * scoped to exactly one tenant via tenantId + tenantSlug.
 */

export function signCustomerToken(customer, tenant) {
  return signToken({
    role: "customer",
    customerId: customer.id,
    tenantId: customer.tenantId,
    tenantSlug: tenant?.slug || null,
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
 * Returns `{ customer }` payload on success or `{ error }` (a
 * ready-to-send NextResponse) on failure.
 */
export async function requireCustomer(request, expectedTenantId = null) {
  const payload = verifyToken(extractToken(request));

  if (!payload || payload.role !== "customer" || !payload.customerId) {
    return { error: err("unauthorized", 401) };
  }

  if (expectedTenantId && payload.tenantId !== expectedTenantId) {
    return { error: err("forbidden", 403) };
  }

  return { customer: payload };
}
