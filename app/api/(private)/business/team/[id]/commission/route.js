import { getDb } from "@/lib/core/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { syncStaffOrders } from "@/lib/business/staff-commission";
import {
  commissionBalance,
  commissionEntries,
  payOutCommission,
} from "@/lib/business/staff-commission-ledger";

const TEAM_OWNER_ROLES = ["owner", "super_admin"];

/** GET /api/business/team/:id/commission - balance and recent entries. */
export async function GET(request, { params }) {
  const { user, error } = await requireModule(request, "teams", null, "read", TEAM_OWNER_ROLES);
  if (error) return error;

  try {
    const { id } = await params;
    const db = getDb();

    await syncStaffOrders(db, { tenantId: user.tenantId, staffId: id, userId: user.userId });

    const [balance, entries] = await Promise.all([
      commissionBalance(db, { tenantId: user.tenantId, staffId: id }),
      commissionEntries(db, { tenantId: user.tenantId, staffId: id }),
    ]);

    return json({ ...balance, entries });
  } catch (e) {
    console.error("Commission load error:", e);
    return err("Failed to load commission", 500);
  }
}

/** POST /api/business/team/:id/commission - pay out { amount, note }. */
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
    });

    return json({ success: true, ...balance });
  } catch (e) {
    if (e.status) return err(e.message, e.status);
    console.error("Commission payout error:", e);
    return err("Failed to record payout", 500);
  }
}
