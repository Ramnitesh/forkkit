import { getDb } from "@/lib/core/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireAuth } from "@/api/_lib/auth";
import { STAFF_LOGIN_ROLES } from "@/lib/auth/permissions";
import { syncStaffOrders } from "@/lib/business/staff-commission";
import { commissionBalance, commissionEntries } from "@/lib/business/staff-commission-ledger";
import { loadMemberWork } from "@/lib/business/team-member-work";
import { teamWorkLabels } from "@/lib/business/team-member-details";

/**
 * GET /api/business/me/commission
 *
 * The signed-in member's own commission: balance, rate and entries. Any team
 * member can read their own earnings, with no page permission needed. The member is
 * always the one in the token; nothing in the request picks whose is read.
 */
export async function GET(request) {
  const { user, error } = await requireAuth(request, STAFF_LOGIN_ROLES);
  if (error) return error;

  try {
    const db = getDb();
    const staffId = user.userId;

    await syncStaffOrders(db, { tenantId: user.tenantId, staffId, userId: staffId });

    const days = Math.min(Math.max(Number(new URL(request.url).searchParams.get("days")) || 30, 1), 365);

    const [balance, entries, rateRows, tenantRows] = await Promise.all([
      commissionBalance(db, { tenantId: user.tenantId, staffId }),
      commissionEntries(db, { tenantId: user.tenantId, staffId }),
      db.query(`SELECT "commissionRate" FROM users WHERE id = $1 AND "tenantId" = $2`, [
        staffId,
        user.tenantId,
      ]),
      db.query(`SELECT template FROM tenants WHERE id = $1`, [user.tenantId]),
    ]);
    const rate = rateRows.rows[0]?.commissionRate;
    const memberWork = await loadMemberWork(db, {
      tenantId: user.tenantId,
      staffId,
      days,
      commissionRate: rate,
    });

    return json({
      ...balance,
      commissionRate: rate === null || rate === undefined ? null : Number(rate),
      days,
      labels: teamWorkLabels(tenantRows.rows[0]?.template || ""),
      work: memberWork.work,
      entries,
    });
  } catch (e) {
    console.error("My commission error:", e);
    return err("Failed to load your commission", 500);
  }
}
