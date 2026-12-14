import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { getCoupon, COUPON_FEATURE_KEY } from "@/lib/growth/coupons";

/**
 * GET /api/business/coupons/[id]
 *
 * One coupon, tenant-scoped.
 */
export async function GET(request, { params }) {
  try {
    const { user, error } = await requireModule(
      request,
      COUPON_FEATURE_KEY,
      "coupons",
      "read",
    );
    if (error) return error;

    await ensureSchema();

    const { id } = await params;

    const coupon = await getCoupon(user.tenantId, id);
    if (!coupon) return err("Coupon not found", 404);

    return json({ coupon });
  } catch (e) {
    console.error("Coupon detail error:", e);
    return err("Failed to load coupon", 500);
  }
}
