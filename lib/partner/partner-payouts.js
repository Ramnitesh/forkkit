import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "../core/mongodb.js";
import { getPartnerSettings, getPartnerAccountById } from "./partners.js";
import { qualifyPendingCommissions, mapCommissionRow } from "./partner-commission.js";

/* =========================================================
   PAYOUTS

   A payout is the settlement of one partner's qualified
   commissions for a calendar month. The platform admin runs the
   batch, reviews it, transfers the money over UPI/bank, then marks
   it paid. Nothing is auto-transferred - there is no gateway - but
   the arithmetic is automatic and the trail is complete.

   The batch is generated, not requested: agents do not have to ask
   for their money. A negative net (a clawback larger than the
   month's earnings) leaves the account with a carried-forward
   negative balance rather than a nonsensical negative payout.
   ========================================================= */

export const PAYOUT_STATUSES = ["pending", "approved", "paid", "rejected"];

/** YYYY-MM for a date, defaulting to now. */
export function periodMonthFor(date = new Date()) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");

  return `${year}-${month}`;
}

/**
 * Generate the monthly batch.
 *
 * Idempotent by construction: a second run for the same period finds
 * no *qualified* commissions left (they were flipped to `payable`),
 * and any account that already has a live payout for the period is
 * skipped.
 */
export async function createPayoutBatch({
  periodMonth = null,
  createdBy = null,
  accountIds = null,
} = {}) {
  await ensureSchema();

  const db = getDb();

  const period = periodMonth ? String(periodMonth).slice(0, 7) : periodMonthFor();

  if (!/^\d{4}-\d{2}$/.test(period)) {
    return { ok: false, error: "periodMonth must look like YYYY-MM." };
  }

  /* Optional narrowing to specific accounts. The admin batch leaves this
   * null and processes everyone; a targeted run (or the verification
   * harness) scopes both the qualification sweep and the grouping so it
   * cannot disturb commissions belonging to anyone else. */
  const scopeIds =
    Array.isArray(accountIds) && accountIds.length ? accountIds : null;

  /* Bring anything past its hold window into `qualified` first. */
  await qualifyPendingCommissions({ accountIds: scopeIds });

  const settings = await getPartnerSettings();

  const payoutMinimum = Number(settings.payoutMinimum || 0);

  const groupParams = scopeIds ? [scopeIds] : [];

  const { rows: groups } = await db.query(
    `
      SELECT "accountId", COALESCE(SUM(amount), 0) AS net
      FROM commissions
      WHERE status = 'qualified'
        AND "payoutId" IS NULL
        ${scopeIds ? `AND "accountId" = ANY($1::text[])` : ""}
      GROUP BY "accountId"
      HAVING COALESCE(SUM(amount), 0) > 0
    `,
    groupParams,
  );

  const created = [];
  const skipped = [];

  for (const group of groups) {
    /* eslint-disable no-await-in-loop */
    const account = await getPartnerAccountById(group.accountId);

    if (!account || account.status !== "active") {
      skipped.push({ accountId: group.accountId, reason: "inactive" });
      continue;
    }

    const net = Math.round(Number(group.net || 0) * 100) / 100;

    /* Below the threshold: leave the commissions qualified so they roll
     * into a later month rather than paying a trivial amount. */
    if (net < payoutMinimum) {
      skipped.push({ accountId: group.accountId, reason: "below_minimum", net });
      continue;
    }

    const client = await db.connect();

    try {
      await client.query("BEGIN");

      /* One live payout per account per period. */
      const { rows: existing } = await client.query(
        `
          SELECT id FROM payouts
          WHERE "accountId" = $1
            AND "periodMonth" = $2
            AND status <> 'rejected'
          LIMIT 1
        `,
        [group.accountId, period],
      );

      if (existing[0]) {
        await client.query("ROLLBACK");
        skipped.push({ accountId: group.accountId, reason: "existing_payout" });
        // eslint-disable-next-line no-continue
        continue;
      }

      const payoutId = uuid();
      const now = new Date().toISOString();

      /* Claim the commissions. FOR UPDATE + the status guard make two
       * concurrent batch runs safe. Clawback rows (negative, status
       * 'qualified') are claimed too, so they net against the batch. */
      const { rows: claimed } = await client.query(
        `
          UPDATE commissions
          SET status = 'payable',
              "payoutId" = $1,
              "periodMonth" = $2
          WHERE "accountId" = $3
            AND status = 'qualified'
            AND "payoutId" IS NULL
          RETURNING amount
        `,
        [payoutId, period, group.accountId],
      );

      if (!claimed.length) {
        await client.query("ROLLBACK");
        // eslint-disable-next-line no-continue
        continue;
      }

      const amount =
        Math.round(
          claimed.reduce((sum, row) => sum + Number(row.amount || 0), 0) * 100,
        ) / 100;

      const method = account.payoutMethod || null;
      const payoutDetails = account.payoutDetails || null;

      const { rows: payoutRows } = await client.query(
        `
          INSERT INTO payouts (
            id, "accountId", "periodMonth", amount, status,
            method, "payoutDetails", "createdBy", "createdAt"
          )
          VALUES ($1, $2, $3, $4, 'pending', $5, $6::jsonb, $7, $8)
          RETURNING *
        `,
        [
          payoutId,
          group.accountId,
          period,
          amount,
          method,
          payoutDetails ? JSON.stringify(payoutDetails) : null,
          createdBy,
          now,
        ],
      );

      await client.query("COMMIT");

      created.push({
        ...payoutRows[0],
        accountName: account.name,
        accountType: account.accountType,
      });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      console.error(`Payout batch failed for ${group.accountId}:`, error);
      skipped.push({ accountId: group.accountId, reason: "error" });
    } finally {
      client.release();
    }
  }

  return { ok: true, periodMonth: period, payouts: created, skipped };
}

export async function approvePayout(id, admin = null) {
  await ensureSchema();

  const db = getDb();

  const now = new Date().toISOString();

  const { rows } = await db.query(
    `
      UPDATE payouts
      SET status = 'approved',
          "approvedBy" = $2,
          "approvedAt" = $3
      WHERE id = $1
        AND status = 'pending'
      RETURNING *
    `,
    [id, admin?.userId || admin?.id || null, now],
  );

  if (!rows[0]) {
    return { ok: false, error: "Payout not found, or it was already processed." };
  }

  return { ok: true, payout: rows[0] };
}

export async function markPayoutPaid(id, { reference = null, note = null } = {}) {
  await ensureSchema();

  const db = getDb();

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const { rows: lockedRows } = await client.query(
      `SELECT * FROM payouts WHERE id = $1 FOR UPDATE`,
      [id],
    );

    const payout = lockedRows[0];

    if (!payout) {
      await client.query("ROLLBACK");
      return { ok: false, error: "Payout not found." };
    }

    if (payout.status === "paid") {
      await client.query("ROLLBACK");
      return { ok: true, payout, alreadyPaid: true };
    }

    if (!["pending", "approved"].includes(payout.status)) {
      await client.query("ROLLBACK");
      return { ok: false, error: `A ${payout.status} payout cannot be marked paid.` };
    }

    const now = new Date().toISOString();

    await client.query(
      `
        UPDATE commissions
        SET status = 'paid',
            "paidAt" = $2,
            "payoutId" = $1
        WHERE "payoutId" = $1
          AND status = 'payable'
      `,
      [id, now],
    );

    const { rows } = await client.query(
      `
        UPDATE payouts
        SET status = 'paid',
            reference = COALESCE($2, reference),
            note = COALESCE($3, note),
            "paidAt" = $4,
            "approvedBy" = COALESCE("approvedBy", $5)
        WHERE id = $1
        RETURNING *
      `,
      [id, reference, note, now, "system"],
    );

    await client.query("COMMIT");

    return { ok: true, payout: rows[0] };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return { ok: false, error: error?.message || "Could not mark the payout paid." };
  } finally {
    client.release();
  }
}

export async function rejectPayout(id, reason = null) {
  await ensureSchema();

  const db = getDb();

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const { rows: lockedRows } = await client.query(
      `SELECT * FROM payouts WHERE id = $1 FOR UPDATE`,
      [id],
    );

    const payout = lockedRows[0];

    if (!payout) {
      await client.query("ROLLBACK");
      return { ok: false, error: "Payout not found." };
    }

    if (payout.status === "paid") {
      await client.query("ROLLBACK");
      return { ok: false, error: "A paid payout cannot be rejected." };
    }

    /* Return the commissions to the qualified pool for a future batch. */
    await client.query(
      `
        UPDATE commissions
        SET status = 'qualified',
            "payoutId" = NULL,
            "periodMonth" = NULL
        WHERE "payoutId" = $1
          AND status = 'payable'
      `,
      [id],
    );

    const { rows } = await client.query(
      `
        UPDATE payouts
        SET status = 'rejected',
            "rejectedReason" = $2
        WHERE id = $1
        RETURNING *
      `,
      [id, reason ? String(reason).slice(0, 300) : null],
    );

    await client.query("COMMIT");

    return { ok: true, payout: rows[0] };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return { ok: false, error: error?.message || "Could not reject the payout." };
  } finally {
    client.release();
  }
}

export async function listPayouts({
  accountId = null,
  status = null,
  periodMonth = null,
  limit = 300,
} = {}) {
  await ensureSchema();

  const db = getDb();

  const conditions = [];
  const values = [];

  if (accountId) {
    values.push(accountId);
    conditions.push(`p."accountId" = $${values.length}`);
  }

  if (status && PAYOUT_STATUSES.includes(status)) {
    values.push(status);
    conditions.push(`p.status = $${values.length}`);
  }

  if (periodMonth) {
    values.push(String(periodMonth).slice(0, 7));
    conditions.push(`p."periodMonth" = $${values.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const safeLimit = Math.min(1000, Math.max(1, Number(limit) || 300));
  values.push(safeLimit);

  const { rows } = await db.query(
    `
      SELECT
        p.*,
        a.name AS "accountName",
        a.phone AS "accountPhone",
        a."accountType" AS "accountType",
        a."referralCode" AS "referralCode"
      FROM payouts p
      LEFT JOIN partner_accounts a ON a.id = p."accountId"
      ${where}
      ORDER BY p."createdAt" DESC
      LIMIT $${values.length}
    `,
    values,
  );

  return rows.map(mapPayoutRow);
}

export function mapPayoutRow(row) {
  return {
    id: row.id,
    accountId: row.accountId,
    accountName: row.accountName || null,
    accountPhone: row.accountPhone || null,
    accountType: row.accountType || null,
    referralCode: row.referralCode || null,
    periodMonth: row.periodMonth,
    amount: Number(row.amount || 0),
    status: row.status,
    method: row.method || null,
    payoutDetails: row.payoutDetails || null,
    reference: row.reference || null,
    note: row.note || null,
    approvedAt: row.approvedAt || null,
    paidAt: row.paidAt || null,
    rejectedReason: row.rejectedReason || null,
    createdAt: row.createdAt,
  };
}

/** The commissions settled by one payout, for the detail drawer. */
export async function getPayoutCommissions(payoutId) {
  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT
        c.id, c.type, c."sourceType", c."sourceRequestId",
        c."grossAmount", c.rate, c.amount, c.status, c."periodMonth",
        c.currency, c.note, c."createdAt", c."qualifiedAt", c."paidAt",
        c."reversalOfId", c."payoutId",
        t.name AS "tenantName", t.slug AS "tenantSlug",
        a.name AS "accountName", a."accountType" AS "accountType"
      FROM commissions c
      LEFT JOIN tenants t ON t.id = c."tenantId"
      LEFT JOIN partner_accounts a ON a.id = c."accountId"
      WHERE c."payoutId" = $1
      ORDER BY c."createdAt" DESC
    `,
    [payoutId],
  );

  return rows.map(mapCommissionRow);
}

export async function getPayoutTotals(accountId) {
  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT
        COALESCE(SUM(amount) FILTER (WHERE status = 'pending'), 0) AS pending,
        COALESCE(SUM(amount) FILTER (WHERE status = 'approved'), 0) AS approved,
        COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0) AS paid
      FROM payouts
      WHERE "accountId" = $1
    `,
    [accountId],
  );

  const row = rows[0] || {};

  return {
    pending: Number(row.pending || 0),
    approved: Number(row.approved || 0),
    paid: Number(row.paid || 0),
  };
}
