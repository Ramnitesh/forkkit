/*
 * The money received on a membership, kept as a ledger so the usage history can show
 * how the credit grew between uses.
 */
import { v4 as uuid } from "uuid";

export const MANUAL_METHODS = ["cash", "upi", "card"];

/** The rail to record: "wallet", else the counter method the owner picked, else plain "manual". */
export function recordedPaymentType(paymentType, method) {
  if (paymentType === "wallet") return "wallet";

  const picked = String(method || "").trim().toLowerCase();

  return MANUAL_METHODS.includes(picked) ? picked : "manual";
}

/* kind: "enrol" (paid when joining), "due" (a part payment completed), "topup" (credit added). */
export async function recordMembershipPayment(db, { tenantId, membershipId, amount, paymentType, paymentMethod = null, kind }) {
  const value = Number(amount || 0);
  if (!(value > 0)) return;

  await db.query(
    `
      INSERT INTO membership_payments (id, "tenantId", "membershipId", amount, "paymentType", kind, "createdAt")
      VALUES ($1, $2, $3, $4, $5, $6, now())
    `,
    [uuid(), tenantId, membershipId, value, paymentType ? recordedPaymentType(paymentType, paymentMethod) : null, kind],
  );
}

/*
 * The payments of these memberships as history entries, newest first. What the memberships
 * hold as paid beyond the ledger (taken before it existed, or imported) is one "earlier" entry
 * dated at the start, so the entries always add up to the amount paid.
 */
export async function getPaymentEntries(db, { tenantId, members }) {
  const ids = members.map((member) => member.id);
  const { rows } = await db.query(
    `
      SELECT p.id, p."membershipId", p.amount, p."paymentType", p.kind, p."createdAt", c.name AS "customerName"
      FROM membership_payments p
      JOIN customer_memberships m ON m.id = p."membershipId"
      LEFT JOIN customers c ON c.id = m."customerId"
      WHERE p."tenantId" = $1 AND p."membershipId" = ANY($2::text[])
    `,
    [tenantId, ids],
  );

  const entries = rows.map((row) => ({ ...row, amount: Number(row.amount), entryType: "payment" }));
  const recorded = entries.reduce((sum, row) => sum + row.amount, 0);
  const paid = members.reduce((sum, member) => sum + Number(member.amountPaid || 0), 0);
  const earlier = Math.round((paid - recorded) * 100) / 100;

  if (earlier > 0.009) {
    const first = members.reduce((best, member) => (!best || new Date(member.startedAt) < new Date(best.startedAt) ? member : best), null);
    entries.push({
      id: `earlier-${first.id}`,
      membershipId: first.id,
      amount: earlier,
      paymentType: null,
      kind: "earlier",
      createdAt: first.startedAt,
      customerName: first.name || first.customerName || null,
      entryType: "payment",
    });
  }

  return entries;
}
