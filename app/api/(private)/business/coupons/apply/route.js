import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import {
  bindCoupon,
  getCouponForRedeemerCustomer,
  normalizeCodeInput,
  COUPON_FEATURE_KEY,
  BOUND_BY_STAFF,
} from "@/lib/growth/coupons";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * POST /api/business/coupons/apply
 *
 * Body: { customerId, code }
 *
 * Applies a coupon code on a customer's behalf.
 *
 * Why this exists: a coupon is usually claimed by the customer typing their
 * own code at signup. That misses everyone who never gets there - someone who
 * orders by phone, someone whose friend told them the code in person, someone
 * who signed up before the feature was switched on. A staff member entering
 * the code on the customer record is the catch-all.
 *
 * It calls the same `bindCoupon` the customer's own signup does, so every
 * guard - program active, code resolves in this tenant, not self-coupon, not
 * the same phone number, one coupon per account - applies identically. A
 * second implementation of those rules is a second set of rules to keep in
 * sync, and the guards are exactly what stops reward farming.
 *
 * The customer does not need to be logged in or have a coupon code of their
 * own; they need an account and no existing coupon.
 *
 * Gated on `coupons:create` rather than `customers:edit`: this writes a
 * coupon and moves wallet money, which is not a customer-profile edit.
 */
export async function POST(request) {
  try {
    const { user, error } = await requireModule(
      request,
      COUPON_FEATURE_KEY,
      "coupons",
      "create",
    );
    if (error) return error;

    const body = await request.json().catch(() => ({}));
    const invalid = refuseBody(privateBodies.couponApply, body);
    if (invalid) return invalid;

    const customerId = String(body?.customerId || "").trim();
    const code = String(body?.code || "").trim();

    if (!customerId) return err("customerId is required", 400);

    /* Normalised here so an empty or all-punctuation code is rejected with a
       400 rather than reaching the bind as a lookup for "" . */
    if (!normalizeCodeInput(code)) return err("Enter a coupon code", 400);

    await ensureSchema();

    const db = getDb();

    /* Tenant-scoped: a staff member must not be able to apply a code to
       another tenant's customer by passing a foreign id. */
    const { rows: customerRows } = await db.query(
      `
        SELECT id, phone, name, "couponCode", "isActive"
        FROM customers
        WHERE id = $1
          AND "tenantId" = $2
        LIMIT 1
      `,
      [customerId, user.tenantId],
    );

    const customer = customerRows[0];

    if (!customer) return err("Customer not found", 404);

    if (!customer.isActive) return err("That customer is deactivated", 400);

    const bound = await bindCoupon({
      tenantId: user.tenantId,
      code,
      redeemerCustomerId: customerId,
      boundBy: BOUND_BY_STAFF,
      /* The JWT claim is `userId`, not `id` - requireModule hands back the
         token payload. Passing `user.id` would silently record nothing. */
      boundByUserId: user.userId || null,
    });

    if (!bound.ok) {
      /* The guards return user-presentable messages ("This account already has
         a coupon", "You cannot use your own coupon code"). Surface them
         as 400 so the dialog can show the reason rather than a generic
         failure - a tenant typing a code needs to know why it did not take. */
      return err(bound.error || "Could not apply that code", 400);
    }

    const coupon = await getCouponForRedeemerCustomer(user.tenantId, customerId);

    return json({
      ok: true,
      coupon,
      bonus: bound.bonus,
      customer: {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
      },
    });
  } catch (e) {
    console.error("Apply coupon error:", e);
    return err("Failed to apply that coupon code", 500);
  }
}