import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { getOrCreateProgram, saveProgram, COUPON_FEATURE_KEY } from "@/lib/growth/coupons";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * GET /api/business/coupons/program
 *
 * The tenant's coupon settings. Creates a defaults row on first read so
 * the panel always has something to render.
 */
export async function GET(request) {
  try {
    const { user, error } = await requireModule(
      request,
      COUPON_FEATURE_KEY,
      "coupons",
      "read",
    );
    if (error) return error;

    await ensureSchema();

    const program = await getOrCreateProgram(user.tenantId);

    return json({ program });
  } catch (e) {
    console.error("Coupon program load error:", e);
    return err("Failed to load coupon settings", 500);
  }
}

/**
 * PUT /api/business/coupons/program
 *
 * Body: { isActive?, sharerRewardAmount?, redeemerRewardAmount?,
 *         minOrderValue?, attributionWindowDays?, qualifiesOn?, requirePaid? }
 *
 * Only the keys present are written, and every value is clamped inside
 * saveProgram, so the client cannot store a negative reward.
 */
export async function PUT(request) {
  try {
    const { user, error } = await requireModule(
      request,
      COUPON_FEATURE_KEY,
      "coupons",
      "edit",
    );
    if (error) return error;

    await ensureSchema();

    const body = await request.json();
    const invalid = refuseBody(privateBodies.couponProgram, body);
    if (invalid) return invalid;

    const result = await saveProgram(user.tenantId, body || {});
    if (!result.ok) return err(result.error || "Nothing to update", 400);

    return json({ success: true, program: result.program });
  } catch (e) {
    console.error("Coupon program save error:", e);
    return err("Failed to save coupon settings", 500);
  }
}
