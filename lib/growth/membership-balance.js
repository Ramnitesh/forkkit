/*
 * The money on a membership, worked out one way everywhere.
 *
 *   paid        - amountPaid: money actually received
 *   credit left - amountPaid minus what has been drawn (discountReceived)
 *   overdrawn   - credit drawn beyond what was paid (discountReceived minus amountPaid); credit left is
 *                 never below 0, so this is shown beside it, in red
 *   due         - pricePaid minus amountPaid (a solo member's unpaid part)
 *   group due   - plan price minus what the run's current members have paid
 *
 * pricePaid is what the member agreed to pay, so it is never spendable money.
 * Pure and client-safe; the *Sql helpers return the same rules for queries.
 */

const num = (value) => Number(value) || 0;

export const toPaise = (value) => Math.round(num(value) * 100) / 100;

const positive = (value) => Math.max(0, toPaise(value));

export const paidAmount = (row) => positive(row?.amountPaid);

export const creditLeft = (row) => positive(num(row?.amountPaid) - num(row?.discountReceived));

export const overdrawn = (row) => positive(num(row?.discountReceived) - num(row?.amountPaid));

export const amountDue = (row) =>
  row?.sharedRunId ? 0 : positive(num(row?.pricePaid) - num(row?.amountPaid));

export const groupDue = (planPrice, funded) => positive(num(planPrice) - num(funded));

export const creditLeftSql = (m) =>
  `GREATEST(ROUND((${m}."amountPaid" - ${m}."discountReceived")::numeric, 2), 0)::float8`;

export const overdrawnSql = (m) =>
  `GREATEST(ROUND((${m}."discountReceived" - ${m}."amountPaid")::numeric, 2), 0)::float8`;

export const amountDueSql = (m) =>
  `(CASE WHEN ${m}."sharedRunId" IS NULL
         THEN GREATEST(ROUND((${m}."pricePaid" - ${m}."amountPaid")::numeric, 2), 0)::float8 ELSE 0 END)`;

/* What the run's members have paid; a cancelled or withdrawn share no longer counts. */
export const runFundedSql = (m) =>
  `(SELECT COALESCE(SUM(f."amountPaid"), 0)
      FROM customer_memberships f
     WHERE f."tenantId" = ${m}."tenantId"
       AND f."sharedRunId" = ${m}."sharedRunId"
       AND f.status <> 'cancelled')`;

/* Combined figures for the whole run: funded, used and credit still left (0 outside a run). */
export const runTotalSql = (m, expr) =>
  `(CASE WHEN ${m}."sharedRunId" IS NULL THEN 0
         ELSE (SELECT COALESCE(SUM(${expr}), 0)::float8
                 FROM customer_memberships f
                WHERE f."tenantId" = ${m}."tenantId"
                  AND f."sharedRunId" = ${m}."sharedRunId"
                  AND f.status <> 'cancelled') END)`;

export const runUsedSql = (m) => runTotalSql(m, `LEAST(f."discountReceived", f."amountPaid")`);

export const runLeftSql = (m) => runTotalSql(m, `GREATEST(f."amountPaid" - f."discountReceived", 0)`);

export const groupDueSql = (m, planPrice) =>
  `(CASE WHEN ${m}."sharedRunId" IS NULL THEN 0
         ELSE GREATEST(ROUND((${planPrice} - ${runFundedSql(m)})::numeric, 2), 0)::float8 END)`;

/*
 * How much of a bill membership credit may pay, given what the plan covered on
 * it. A plan limited to some products pays only those, after their discount; an
 * unrestricted plan, or a bill made up entirely of covered lines, pays what is
 * owed. Nothing eligible (or the use limit reached) pays nothing. The credit
 * left on the run is a separate cap.
 */
export function membershipPayable({ owed, subtotal, eligibleAmount, discount, restricted }) {
  const bill = positive(owed);

  /* A record with a discount but no eligibility figure predates that column. */
  if (!(num(eligibleAmount) > 0)) return num(discount) > 0 ? bill : 0;

  if (!restricted || num(eligibleAmount) >= num(subtotal)) return bill;

  return Math.min(bill, positive(num(eligibleAmount) - num(discount)));
}
