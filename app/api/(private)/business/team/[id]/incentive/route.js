import { getDb } from "@/lib/core/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import {
  commissionEntries,
  incentiveBalance,
  payOutCommission,
} from "@/lib/business/staff-commission-ledger";
import { incentiveProgress, syncMemberIncentives } from "@/lib/business/staff-incentive";

const TEAM_OWNER_ROLES = ["owner", "super_admin"];

/** GET /api/business/team/:id/incentive - this month's progress, balance and entries. */
export async function GET(request, { params }) {
  const { user, error } = await requireModule(request, "teams", null, "read", TEAM_OWNER_ROLES);
  if (error) return error;

  try {
    const { id } = await params;
    const db = getDb();

    await syncMemberIncentives(db, { tenantId: user.tenantId, staffId: id, userId: user.userId });

    const [balance, entries, progress] = await Promise.all([
      incentiveBalance(db, { tenantId: user.tenantId, staffId: id }),
      commissionEntries(db, { tenantId: user.tenantId, staffId: id, incentive: true }),
      incentiveProgress(db, { tenantId: user.tenantId, staffId: id }),
    ]);

    return json({ ...balance, entries, progress });
  } catch (e) {
    console.error("Incentive load error:", e);
    return err("Failed to load incentive", 500);
  }
}

/** POST /api/business/team/:id/incentive - pay out { amount, note } from the incentive balance. */
export async function POST(request, { params }) {
  const { user, error } = await requireModule(request, "teams", null, "read", TEAM_OWNER_ROLES);
  if (error) return error;

  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const balance = await payOutCommission(getDb(), {
      tenantId: user.tenantId,
      staffId: id,
      amount: body?.amount,
      note: body?.note,
      method: body?.method,
      userId: user.userId,
      incentive: true,
    });

    return json({ success: true, ...balance });
  } catch (e) {
    if (e.status) return err(e.message, e.status);
    console.error("Incentive payout error:", e);
    return err("Failed to record payout", 500);
  }
}
