import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { listCoupons, COUPON_FEATURE_KEY } from "@/lib/growth/coupons";

/**
 * GET /api/business/coupons
 *
 * Every coupon for this tenant, newest first, plus the counts behind the
 * stat strip.
 *
 * Query: ?status=pending|qualified|credited|expired|rejected&q=&limit=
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

    const { searchParams } = new URL(request.url);

    const result = await listCoupons(user.tenantId, {
      status: searchParams.get("status"),
      search: searchParams.get("q") || "",
      limit: searchParams.get("limit") || 100,
    });

    return json(result);
  } catch (e) {
    console.error("Coupon list error:", e);
    return err("Failed to load coupons", 500);
  }
}
