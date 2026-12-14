import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { resolveCouponCode } from "@/lib/growth/coupons";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { publicBodies } from "@/lib/core/public-body-schemas.mjs";

/**
 * POST /api/customer/coupons/validate
 *
 * Body: { tenantSlug, code }
 *
 * Checks a coupon code while the customer is still typing it, so a
 * mistyped or forwarded-broken code is caught on the spot instead of
 * failing silently at OTP verification - by which point they have already
 * typed their phone number and waited for an SMS.
 *
 * Public on purpose: this runs before the customer has an account, and the
 * code is a public identifier rather than a secret. It is safe to expose
 * because the code space is 6 characters from a 31-glyph alphabet (~887M
 * combinations, not brute-forceable), and the response carries only a first
 * name. It never confirms a code belongs to a *different* store - the lookup
 * is tenant-scoped by slug.
 *
 * Returns { valid: true, invitedBy } or { valid: false, error }.
 */
export async function POST(request) {
  try {
    const body = await request.json().catch(() => null);
    if (body === null) return err("Invalid request body", 400);
    const invalid = refuseBody(publicBodies.couponCheck, body);
    if (invalid) return invalid;
    const { tenantSlug, code } = body;

    if (!tenantSlug) return err("tenantSlug is required", 400);

    await ensureSchema();

    const db = getDb();

    const { rows: tenantRows } = await db.query(
      `SELECT id FROM tenants WHERE slug = $1 LIMIT 1`,
      [String(tenantSlug).trim()],
    );

    if (!tenantRows[0]) return err("Store not found", 404);

    const resolved = await resolveCouponCode(tenantRows[0].id, code);

    if (!resolved.ok) {
      return json({ valid: false, error: resolved.error });
    }

    return json({
      valid: true,
      /* First name only - enough to confirm "your friend invited you"
         without leaking the sharer's full name or phone. */
      invitedBy: resolved.sharer.firstName || "a friend",
    });
  } catch (e) {
    console.error("Coupon code validation error:", e);
    return err("Could not check that code", 500);
  }
}
