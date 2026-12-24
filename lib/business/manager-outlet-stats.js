/*
 * What a manager's outlet-revenue commission rests on, for their page in the team screen: the completed
 * sales of the outlet they cover (the whole business when they have none) and the commission they have
 * earned on them. Only managers who have an outlet commission rate set get this.
 */
import { OUTLET_REVENUE_NOTE } from "./staff-commission-math.js";

const IST_DAY = (column) => `(${column}::timestamptz AT TIME ZONE 'Asia/Kolkata')::date`;
const num = (value) => Math.round(Number(value || 0) * 100) / 100;

/** `since` is a YYYY-MM-DD day (India); returns null when the member has no outlet commission rate. */
export async function loadManagerOutletStats(db, { tenantId, member, outletName, since }) {
  if (member.role !== "manager" || member.managerCommissionRate === null || member.managerCommissionRate === undefined) {
    return null;
  }

  const [sales, earned] = await Promise.all([
    db.query(
      `SELECT COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue
         FROM orders
        WHERE "tenantId" = $1
          AND ($2::text IS NULL OR "outletId" = $2::text)
          AND LOWER(TRIM(COALESCE(status, ''))) = 'completed'
          AND ${IST_DAY(`"createdAt"`)} >= $3::date`,
      [tenantId, member.outletId || null, since],
    ),
    db.query(
      `SELECT COALESCE(SUM(amount), 0) AS amount
         FROM staff_commission_entries
        WHERE "tenantId" = $1 AND "staffId" = $2 AND kind IN ('earned', 'reversal') AND note = $3
          AND ${IST_DAY(`"createdAt"`)} >= $4::date`,
      [tenantId, member.id, OUTLET_REVENUE_NOTE, since],
    ),
  ]);

  return {
    outletName: member.outletId ? outletName || "Outlet" : "All outlets",
    orders: Number(sales.rows[0]?.orders || 0),
    revenue: num(sales.rows[0]?.revenue),
    rate: Number(member.managerCommissionRate),
    commissionEarned: num(earned.rows[0]?.amount),
  };
}
