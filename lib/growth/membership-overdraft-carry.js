/**
 * Renewing a membership settles its overdraft.
 *
 * A POS bill can be put on a member's plan past their credit, which leaves
 * the run overdrawn (discountReceived above amountPaid). Nothing negative is
 * stored, so when the same customer takes the same plan again the old run's
 * overdraft moves onto the new run as already-used credit and the old run is
 * clamped back to a zero balance. Collecting the plan price then leaves
 * price - overdraft as credit.
 *
 * Runs inside the caller's transaction (`client`). Returns the amount carried.
 */
export async function carryOverdraft(client, { tenantId, customerId, planId }) {
  const { rows } = await client.query(
    `
      WITH old AS (
        SELECT id, "discountReceived" - "amountPaid" AS unused
        FROM customer_memberships
        WHERE "tenantId" = $1
          AND "customerId" = $2
          AND "planId" = $3
          AND "groupId" IS NULL
          AND "discountReceived" > "amountPaid"
        FOR UPDATE
      ), fixed AS (
        UPDATE customer_memberships m
        SET "discountReceived" = m."amountPaid"
        FROM old
        WHERE m.id = old.id
        RETURNING old.unused
      )
      SELECT COALESCE(SUM(unused), 0) AS carried FROM fixed
    `,
    [tenantId, customerId, planId],
  );

  return Math.max(0, Number(rows[0]?.carried || 0));
}

/* Overdraft of one run (pure; used by tests and the UI). */
export function overdraftOf(run) {
  return Math.max(
    0,
    Number(run?.discountReceived || 0) - Number(run?.amountPaid || 0),
  );
}
