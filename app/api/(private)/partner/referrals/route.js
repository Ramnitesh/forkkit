import { json } from "@/api/_lib/helpers";
import { requirePartner } from "@/api/_lib/partner-auth";
import { listReferralsForAccount } from "@/lib/partner/partners";

/** GET /api/partner/referrals - the merchants attributed to the caller's circle. */
export async function GET(request) {
  try {
    const auth = await requirePartner(request);

    if (auth.error) return auth.error;

    const account = auth.account;
    if (!account?.id) {
      return json({ error: "Invalid partner session." }, { status: 401 });
    }

    const referrals = await listReferralsForAccount(account);

    return json({ referrals });
  } catch (error) {
    console.error("[partner/referrals] Failed to load referrals:", error);
    return json(
      { error: error?.message || "Failed to load referrals." },
      { status: 500 },
    );
  }
}
