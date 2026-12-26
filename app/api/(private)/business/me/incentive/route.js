import { getDb } from "@/lib/core/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireAuth } from "@/api/_lib/auth";
import { STAFF_LOGIN_ROLES } from "@/lib/auth/permissions";
import { commissionEntries, incentiveBalance } from "@/lib/business/staff-commission-ledger";
import { incentiveProgress, syncMemberIncentives } from "@/lib/business/staff-incentive";

/**
 * GET /api/business/me/incentive
 *
 * The signed-in member's own incentive: this month's progress, balance and entries. The member
 * is always the one in the token; nothing in the request picks whose is read.
 */
export async function GET(request) {
  const { user, error } = await requireAuth(request, STAFF_LOGIN_ROLES);
  if (error) return error;

  try {
    const db = getDb();
    const staffId = user.userId;

    await syncMemberIncentives(db, { tenantId: user.tenantId, staffId, userId: staffId });

    const [balance, entries, progress] = await Promise.all([
      incentiveBalance(db, { tenantId: user.tenantId, staffId }),
      commissionEntries(db, { tenantId: user.tenantId, staffId, incentive: true }),
      incentiveProgress(db, { tenantId: user.tenantId, staffId }),
    ]);

    return json({ ...balance, entries, progress });
  } catch (e) {
    console.error("My incentive error:", e);
    return err("Failed to load your incentive", 500);
  }
}
