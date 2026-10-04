import { getDb, ensureSchema } from "@/lib/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { getReferral, REFERRAL_FEATURE_KEY } from "@/lib/referrals";

/**
 * GET /api/business/referrals/[id]
 *
 * One referral, tenant-scoped.
 */
export async function GET(request, { params }) {
  try {
    const { user, error } = await requireModule(
      request,
      REFERRAL_FEATURE_KEY,
      "referrals",
      "read",
    );
    if (error) return error;

    await ensureSchema();

    const { id } = await params;

    const referral = await getReferral(user.tenantId, id);
    if (!referral) return err("Referral not found", 404);

    return json({ referral });
  } catch (e) {
    console.error("Referral detail error:", e);
    return err("Failed to load referral", 500);
  }
}
