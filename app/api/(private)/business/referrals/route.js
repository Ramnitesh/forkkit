import { getDb, ensureSchema } from "@/lib/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { listReferrals, REFERRAL_FEATURE_KEY } from "@/lib/referrals";

/**
 * GET /api/business/referrals
 *
 * Every referral for this tenant, newest first, plus the counts behind the
 * stat strip.
 *
 * Query: ?status=pending|qualified|credited|expired|rejected&q=&limit=
 */
export async function GET(request) {
  try {
    const { user, error } = await requireModule(
      request,
      REFERRAL_FEATURE_KEY,
      "referrals",
      "read",
    );
    if (error) return error;

    await ensureSchema();

    const { searchParams } = new URL(request.url);

    const result = await listReferrals(user.tenantId, {
      status: searchParams.get("status"),
      search: searchParams.get("q") || "",
      limit: searchParams.get("limit") || 100,
    });

    return json(result);
  } catch (e) {
    console.error("Referral list error:", e);
    return err("Failed to load referrals", 500);
  }
}
