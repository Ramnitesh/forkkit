import { getDb, ensureSchema } from "@/lib/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import {
  bindReferral,
  getReferralForReferredCustomer,
  normalizeCodeInput,
  REFERRAL_FEATURE_KEY,
  BOUND_BY_STAFF,
} from "@/lib/referrals";

/**
 * POST /api/business/referrals/apply
 *
 * Body: { customerId, code }
 *
 * Applies a referral code on a customer's behalf.
 *
 * Why this exists: a referral is usually claimed by the customer typing their
 * own code at signup. That misses everyone who never gets there — someone who
 * orders by phone, someone whose friend told them the code in person, someone
 * who signed up before the feature was switched on. A staff member entering
 * the code on the customer record is the catch-all.
 *
 * It calls the same `bindReferral` the customer's own signup does, so every
 * guard — program active, code resolves in this tenant, not self-referral, not
 * the same phone number, one referral per account — applies identically. A
 * second implementation of those rules is a second set of rules to keep in
 * sync, and the guards are exactly what stops reward farming.
 *
 * The customer does not need to be logged in or have a referral code of their
 * own; they need an account and no existing referral.
 *
 * Gated on `referrals:create` rather than `customers:edit`: this writes a
 * referral and moves wallet money, which is not a customer-profile edit.
 */
export async function POST(request) {
  try {
    const { user, error } = await requireModule(
      request,
      REFERRAL_FEATURE_KEY,
      "referrals",
      "create",
    );
    if (error) return error;

    const body = await request.json().catch(() => ({}));

    const customerId = String(body?.customerId || "").trim();
    const code = String(body?.code || "").trim();

    if (!customerId) return err("customerId is required", 400);

    /* Normalised here so an empty or all-punctuation code is rejected with a
       400 rather than reaching the bind as a lookup for "" . */
    if (!normalizeCodeInput(code)) return err("Enter a referral code", 400);

    await ensureSchema();

    const db = getDb();

    /* Tenant-scoped: a staff member must not be able to apply a code to
       another tenant's customer by passing a foreign id. */
    const { rows: customerRows } = await db.query(
      `
        SELECT id, phone, name, "referralCode", "isActive"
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

    const bound = await bindReferral({
      tenantId: user.tenantId,
      code,
      referredCustomerId: customerId,
      boundBy: BOUND_BY_STAFF,
      /* The JWT claim is `userId`, not `id` — requireModule hands back the
         token payload. Passing `user.id` would silently record nothing. */
      boundByUserId: user.userId || null,
    });

    if (!bound.ok) {
      /* The guards return user-presentable messages ("This account already has
         a referral", "You cannot use your own referral code"). Surface them
         as 400 so the dialog can show the reason rather than a generic
         failure — a tenant typing a code needs to know why it did not take. */
      return err(bound.error || "Could not apply that code", 400);
    }

    const referral = await getReferralForReferredCustomer(user.tenantId, customerId);

    return json({
      ok: true,
      referral,
      bonus: bound.bonus,
      customer: {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
      },
    });
  } catch (e) {
    console.error("Apply referral error:", e);
    return err("Failed to apply that referral code", 500);
  }
}