import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { getMembershipUsageDetail } from "@/lib/growth/membership";

/**
 * GET /api/business/membership/usage?membershipId=…
 *
 * Per-customer-per-membership detail: purchase/renewal payments,
 * every redeemed benefit (which services/products, how many times,
 * discounts received, wallet used) and the rollup totals.
 */
export async function GET(request) {
  const { user, error } = await requireModule(request, "membership", "membership");

  if (error) return error;

  try {
    const { searchParams } = new URL(request.url);

    const membershipId = String(searchParams.get("membershipId") || "");

    if (!membershipId) {
      return err("membershipId is required", 400);
    }

    /* ?scope=member is that membership only; the default adds the rest of a shared group. */
    const scope = searchParams.get("scope") === "member" ? "member" : "group";
    const detail = await getMembershipUsageDetail(user.tenantId, membershipId, { scope });

    if (!detail) {
      return err("Membership not found", 404);
    }

    return json(detail);
  } catch (e) {
    console.error("Membership usage GET error:", e);
    return err("Failed to load membership usage", 500);
  }
}
