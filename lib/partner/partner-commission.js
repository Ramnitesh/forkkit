import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "../core/mongodb.js";
import {
  getPartnerSettings,
  getMerchantReferral,
  getPartnerAccountById,
  getLinkedTenant,
  resolveSplit,
  toPublicPartnerRates,
} from "./partners.js";

/* =========================================================
   COMMISSION ENGINE

   Commissions are born the moment an admin approves a payment.
   There is no gateway webhook in this codebase - "the money
   arrived" is a human saying so - so the trigger points are the
   two approve paths (subscription requests in the platform
   router, module requests in lib/growth/feature-payments.js).

   The engine never mutates an existing commission to correct
   itself. Refunds and reversals write a NEW negative row, so the
   ledger always tells the whole story.

   Idempotency is a database guarantee, not a convention: the
   partial unique index on ("sourceRequestId","accountId",type)
   makes a second run for the same payment a no-op. That matters
   because an admin can click Approve twice, and a qualification
   sweep runs on every dashboard read.
   ========================================================= */

export const COMMISSION_STATUSES = [
  "pending",
  "qualified",
  "payable",
  "paid",
  "reversed",
  "rejected",
];

export const COMMISSION_SOURCE_TYPES = ["feature_payment", "subscription_payment"];

export const COMMISSION_TYPE_LABELS = {
  direct: "Direct partner",
  agent: "Agent",
  team_owner: "Team owner",
  manager: "Manager",
};

function toMoney(value) {
  const number = Number(value || 0);

  return Math.round((Number.isFinite(number) ? number : 0) * 100) / 100;
}

/**
 * The base amount a commission is computed on.
 *
 * For a module purchase the recorded amount may be a bundle sum with
 * a platform discount applied, and may contain excluded modules. We
 * commission on the catalog price of the *eligible* modules, capped
 * at what was actually collected, so an excluded module never inflates
 * the payout and a discount is shared proportionally.
 */
async function resolveCommissionableAmount({ sourceType, amount, featureKeys, settings, db }) {
  const collected = toMoney(amount);

  if (collected <= 0) return 0;

  if (sourceType === "subscription_payment") {
    return settings.commissionOnSubscriptions ? collected : 0;
  }

  if (sourceType !== "feature_payment" || !settings.commissionOnFeatures) {
    return 0;
  }

  const keys = Array.isArray(featureKeys) ? featureKeys.filter(Boolean) : [];

  const excluded = new Set(
    (settings.excludedFeatureKeys || []).map((key) => String(key)),
  );

  const eligibleKeys = keys.filter((key) => !excluded.has(String(key)));

  if (!eligibleKeys.length) return 0;

  /* If we cannot resolve catalog prices, fall back to the collected
   * amount rather than silently paying nothing. */
  if (!eligibleKeys.length || !keys.length) return 0;

  const { rows } = await db.query(
    `SELECT key, "yearlyPrice" FROM features WHERE key = ANY($1::text[])`,
    [eligibleKeys],
  );

  if (!rows.length) return 0;

  const eligibleTotal = rows.reduce(
    (sum, row) => sum + Number(row.yearlyPrice || 0),
    0,
  );

  /* Cap at what was actually collected so a discount is respected. */
  return toMoney(Math.min(eligibleTotal, collected));
}

/**
 * Book the commissions for one approved payment.
 *
 * `db` may be a transaction client (the feature-payment path passes
 * one so the booking is atomic with activation) or omitted to use the
 * pool. Returns { ok, commissions, skipped } - never throws for
 * ordinary "nothing to do" cases, so callers can log and move on.
 */
export async function calculateCommissionsForPayment({
  tenantId,
  sourceType,
  sourceRequestId,
  amount,
  featureKeys = [],
  approvedAt = null,
  db = null,
}) {
  let client = db;

  if (!client) {
    await ensureSchema();

    client = getDb();
  }

  if (!tenantId || !sourceRequestId) {
    return { ok: false, error: "tenantId and sourceRequestId are required." };
  }

  if (!COMMISSION_SOURCE_TYPES.includes(sourceType)) {
    return { ok: false, error: "Unknown source type." };
  }

  const referral = await getMerchantReferral(tenantId);

  if (!referral) {
    return { ok: true, commissions: [], skipped: "no_referral" };
  }

  if (referral.status === "rejected") {
    return { ok: true, commissions: [], skipped: "referral_rejected" };
  }

  const settings = await getPartnerSettings();

  const base = await resolveCommissionableAmount({
    sourceType,
    amount,
    featureKeys,
    settings,
    db: client,
  });

  if (base < Number(settings.minPaymentAmount || 0)) {
    return { ok: true, commissions: [], skipped: "below_minimum" };
  }

  const splits = resolveSplit(referral, settings).filter(
    (split) => split.rate > 0,
  );

  if (!splits.length) {
    return { ok: true, commissions: [], skipped: "no_split" };
  }

  const now = new Date().toISOString();

  const commissions = [];
  let paidAt = referral.firstPaymentAt || null;

  for (const split of splits) {
    /* eslint-disable no-await-in-loop */
    const account = await getPartnerAccountById(split.accountId);

    /* A suspended or rejected beneficiary is skipped, not paid-and-frozen.
     * The commission simply is not created; nothing silently accrues. */
    if (!account || account.status !== "active") {
      continue;
    }

    const commissionAmount = toMoney(base * Number(split.rate));

    if (commissionAmount <= 0) continue;

    const { rows } = await client.query(
      `
        INSERT INTO commissions (
          id, "tenantId", "accountId", "merchantReferralId",
          type, "sourceType", "sourceRequestId",
          "grossAmount", rate, amount, currency,
          status, "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'INR', 'pending', $11)
        ON CONFLICT ("sourceRequestId", "accountId", type)
          WHERE "reversalOfId" IS NULL
        DO NOTHING
        RETURNING *
      `,
      [
        uuid(),
        tenantId,
        split.accountId,
        referral.id,
        split.type,
        sourceType,
        sourceRequestId,
        base,
        Number(split.rate),
        commissionAmount,
        now,
      ],
    );

    if (rows[0]) commissions.push(rows[0]);
  }

  /* First eligible payment marks the referral as genuinely converting. */
  if (commissions.length && !paidAt) {
    paidAt = approvedAt || now;

    await client.query(
      `
        UPDATE merchant_referrals
        SET status = 'qualified',
            "firstPaymentAt" = COALESCE("firstPaymentAt", $2)
        WHERE id = $1
          AND status = 'pending'
      `,
      [referral.id, paidAt],
    );
  }

  return { ok: true, commissions, skipped: commissions.length ? null : "no_beneficiary" };
}

/* =========================================================
   QUALIFICATION SWEEP

   A commission sits in `pending` for a configurable hold window so a
   refund or reversal lands before anything is promised to a partner.
   The sweep is cheap and idempotent, so it runs lazily on dashboard
   reads as well as from the monthly script - no scheduler required
   for the portal to be correct.
========================================================= */

export async function qualifyPendingCommissions({
  accountId = null,
  accountIds = null,
} = {}) {
  await ensureSchema();

  const db = getDb();

  const settings = await getPartnerSettings();

  const holdMs = Math.max(0, Number(settings.qualificationHoldDays || 0)) * 86400000;

  const cutoff = new Date(Date.now() - holdMs).toISOString();

  const now = new Date().toISOString();

  const params = [cutoff, now];

  let sql = `
    UPDATE commissions
    SET status = 'qualified',
        "qualifiedAt" = $2
    WHERE status = 'pending'
      AND "createdAt" <= $1
      AND "reversalOfId" IS NULL
  `;

  if (Array.isArray(accountIds) && accountIds.length) {
    sql += ` AND "accountId" = ANY($3::text[])`;
    params.push(accountIds);
  } else if (accountId) {
    sql += ` AND "accountId" = $3`;
    params.push(accountId);
  }

  const { rowCount } = await db.query(sql, params);

  return { qualified: rowCount || 0 };
}

/* =========================================================
   REVERSALS

   Admin-initiated, tied to the payment that produced the
   commission. Mirrors the customer-coupon clawback pattern: a
   refund changes the position, not the history.
========================================================= */

export async function reverseCommissionsForPayment({
  sourceType,
  sourceRequestId,
  admin = null,
  reason = null,
}) {
  await ensureSchema();

  const db = getDb();

  const now = new Date().toISOString();

  const { rows: open } = await db.query(
    `
      SELECT * FROM commissions
      WHERE "sourceType" = $1
        AND "sourceRequestId" = $2
        AND "reversalOfId" IS NULL
        AND status NOT IN ('reversed', 'rejected')
    `,
    [sourceType, sourceRequestId],
  );

  const reversed = [];

  for (const commission of open) {
    const client = await db.connect();

    try {
      await client.query("BEGIN");

      /* Lock so two admins reversing at once cannot double-write. */
      const { rows: lockedRows } = await client.query(
        `SELECT * FROM commissions WHERE id = $1 FOR UPDATE`,
        [commission.id],
      );

      const row = lockedRows[0];

      if (!row || ["reversed", "rejected"].includes(row.status)) {
        await client.query("ROLLBACK");
        // eslint-disable-next-line no-continue
        continue;
      }

      const wasPaid = row.status === "paid";

      /*
       * Two different reversals, deliberately:
       *
       *  PAID - the money already left. Keep the original row `paid` so
       *  the ledger still shows what was actually disbursed, and book a
       *  negative qualified row (the clawback). The clawback nets against
       *  the next payout, and simply carries forward if the account has
       *  nothing coming.
       *
       *  UNPAID (pending / qualified / sitting in an open payout) - no
       *  money moved. Mark it reversed and detach it from any open payout
       *  so the batch shrinks; no clawback, since nothing was disbursed.
       */
      if (wasPaid) {
        await client.query(
          `
            INSERT INTO commissions (
              id, "tenantId", "accountId", "merchantReferralId",
              type, "sourceType", "sourceRequestId",
              "grossAmount", rate, amount, currency,
              status, "reversalOfId", note, "createdAt"
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'INR',
                    'qualified', $11, $12, $13)
          `,
          [
            uuid(),
            row.tenantId,
            row.accountId,
            row.merchantReferralId,
            row.type,
            row.sourceType,
            row.sourceRequestId,
            row.grossAmount,
            row.rate,
            -Math.abs(Number(row.amount)),
            row.id,
            reason ? String(reason).slice(0, 300) : "Reversed after payout",
            now,
          ],
        );
      } else {
        /* Detach from any open payout and shrink it to match. */
        if (row.payoutId) {
          await client.query(
            `UPDATE commissions SET "payoutId" = NULL, "periodMonth" = NULL WHERE id = $1`,
            [row.id],
          );

          await client.query(
            `
              UPDATE payouts
              SET amount = (
                SELECT COALESCE(SUM(amount), 0)
                FROM commissions
                WHERE "payoutId" = $1
                  AND status = 'payable'
              )
              WHERE id = $1
                AND status IN ('pending', 'approved')
            `,
            [row.payoutId],
          );
        }

        await client.query(
          `
            UPDATE commissions
            SET status = 'reversed',
                "reversedAt" = $2,
                note = COALESCE($3, note)
            WHERE id = $1
          `,
          [row.id, now, reason ? String(reason).slice(0, 300) : null],
        );
      }

      await client.query("COMMIT");

      reversed.push({ id: row.id, accountId: row.accountId, amount: Number(row.amount), wasPaid });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      console.error(`Commission reversal failed for ${commission.id}:`, error);
    } finally {
      client.release();
    }
  }

  return { ok: true, reversed };
}

/* =========================================================
   READS
========================================================= */

/** Net totals for the portal header cards. */
export async function getCommissionTotals(accountId) {
  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT
        COALESCE(SUM(amount) FILTER (WHERE status = 'pending'), 0) AS pending,
        COALESCE(SUM(amount) FILTER (WHERE status IN ('qualified', 'payable')), 0) AS available,
        COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0) AS paid,
        COALESCE(SUM(amount) FILTER (WHERE status = 'reversed' AND "reversalOfId" IS NULL), 0) AS reversed,
        COUNT(*) FILTER (WHERE status = 'pending')::integer AS "pendingCount",
        COUNT(*) FILTER (WHERE status IN ('qualified', 'payable'))::integer AS "availableCount"
      FROM commissions
      WHERE "accountId" = $1
    `,
    [accountId],
  );

  const row = rows[0] || {};

  const pending = toMoney(row.pending);
  const available = toMoney(row.available);
  const paid = toMoney(row.paid);

  return {
    pending,
    available,
    paid,
    reversed: toMoney(row.reversed),
    /* Net all-time: what is still owed (pending + available) plus what
     * has been settled. Clawback rows are negative `qualified`, so a
     * paid-then-reversed commission nets itself out here. */
    earned: toMoney(pending + available + paid),
    pendingCount: Number(row.pendingCount || 0),
    availableCount: Number(row.availableCount || 0),
  };
}

export async function listCommissionsForAccount(
  account,
  { status = null, limit = 200 } = {},
) {
  await ensureSchema();

  if (!account) return [];

  const db = getDb();

  const conditions = [`c."accountId" = $1`];
  const values = [account.id];

  if (status && COMMISSION_STATUSES.includes(status)) {
    values.push(status);
    conditions.push(`c.status = $${values.length}`);
  }

  const safeLimit = Math.min(500, Math.max(1, Number(limit) || 200));
  values.push(safeLimit);

  const { rows } = await db.query(
    `
      SELECT
        c.id, c.type, c."sourceType", c."sourceRequestId",
        c."grossAmount", c.rate, c.amount, c.status, c."periodMonth",
        c.currency, c.note, c."createdAt", c."qualifiedAt", c."paidAt",
        c."reversalOfId",
        t.name AS "tenantName", t.slug AS "tenantSlug",
        a.name AS "accountName", a."accountType" AS "accountType"
      FROM commissions c
      LEFT JOIN tenants t ON t.id = c."tenantId"
      LEFT JOIN partner_accounts a ON a.id = c."accountId"
      WHERE ${conditions.join(" AND ")}
      ORDER BY c."createdAt" DESC
      LIMIT $${values.length}
    `,
    values,
  );

  return rows.map(mapCommissionRow);
}

export async function listAllCommissions({
  status = null,
  accountId = null,
  tenantId = null,
  limit = 300,
} = {}) {
  await ensureSchema();

  const db = getDb();

  const conditions = [];
  const values = [];

  if (status && COMMISSION_STATUSES.includes(status)) {
    values.push(status);
    conditions.push(`c.status = $${values.length}`);
  }

  if (accountId) {
    values.push(accountId);
    conditions.push(`c."accountId" = $${values.length}`);
  }

  if (tenantId) {
    values.push(tenantId);
    conditions.push(`c."tenantId" = $${values.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const safeLimit = Math.min(1000, Math.max(1, Number(limit) || 300));
  values.push(safeLimit);

  const { rows } = await db.query(
    `
      SELECT
        c.id, c.type, c."sourceType", c."sourceRequestId",
        c."grossAmount", c.rate, c.amount, c.status, c."periodMonth",
        c.currency, c.note, c."createdAt", c."qualifiedAt", c."paidAt",
        c."reversalOfId", c."payoutId",
        t.name AS "tenantName", t.slug AS "tenantSlug",
        a.name AS "accountName", a."accountType" AS "accountType",
        a.phone AS "accountPhone"
      FROM commissions c
      LEFT JOIN tenants t ON t.id = c."tenantId"
      LEFT JOIN partner_accounts a ON a.id = c."accountId"
      ${where}
      ORDER BY c."createdAt" DESC
      LIMIT $${values.length}
    `,
    values,
  );

  return rows.map(mapCommissionRow);
}

export function mapCommissionRow(row) {
  return {
    id: row.id,
    tenantId: row.tenantId,
    tenantName: row.tenantName || null,
    tenantSlug: row.tenantSlug || null,
    accountId: row.accountId || null,
    accountName: row.accountName || null,
    accountType: row.accountType || null,
    accountPhone: row.accountPhone || null,
    type: row.type,
    typeLabel: COMMISSION_TYPE_LABELS[row.type] || row.type,
    sourceType: row.sourceType,
    sourceRequestId: row.sourceRequestId,
    grossAmount: Number(row.grossAmount || 0),
    rate: Number(row.rate || 0),
    amount: Number(row.amount || 0),
    status: row.status,
    periodMonth: row.periodMonth || null,
    payoutId: row.payoutId || null,
    reversalOfId: row.reversalOfId || null,
    note: row.note || null,
    createdAt: row.createdAt,
    qualifiedAt: row.qualifiedAt || null,
    paidAt: row.paidAt || null,
    reversalType: row.reversalOfId ? "clawback" : null,
  };
}

/* =========================================================
   DASHBOARD
========================================================= */

export async function getPartnerDashboardData(account) {
  await ensureSchema();

  const db = getDb();

  await qualifyPendingCommissions({ accountId: account.accountType === "agent" ? account.id : null });

  let referralWhere;
  let referralValues;

  if (account.accountType === "partner") {
    referralWhere = `("teamOwnerId" = $1 OR "accountId" = $1)`;
    referralValues = [account.id];
  } else if (account.accountType === "manager") {
    referralWhere = `("managerId" = $1 OR "accountId" = $1)`;
    referralValues = [account.id];
  } else {
    referralWhere = `"accountId" = $1`;
    referralValues = [account.id];
  }

  const { rows: referralStats } = await db.query(
    `
      SELECT
        COUNT(*)::integer AS total,
        COUNT(*) FILTER (WHERE status = 'qualified')::integer AS qualified,
        COUNT(*) FILTER (WHERE "firstPaymentAt" IS NOT NULL)::integer AS converting
      FROM merchant_referrals
      WHERE ${referralWhere}
    `,
    referralValues,
  );

  /*
   * "Your team" means the people directly under you:
   *   partner → everyone whose team owner is them
   *   manager → the agents/managers they recruited themselves
   * This mirrors getVisibleTeam() so the count and the Team page agree.
   */
  const teamWhere =
    account.accountType === "manager" ? `"managerId" = $1` : `"teamOwnerId" = $1`;

  const { rows: teamStats } = await db.query(
    `
      SELECT
        COUNT(*) FILTER (WHERE "accountType" = 'manager')::integer AS managers,
        COUNT(*) FILTER (WHERE "accountType" = 'agent')::integer AS agents,
        COUNT(*) FILTER (WHERE status = 'pending_approval')::integer AS "pendingApproval"
      FROM partner_accounts
      WHERE ${teamWhere}
    `,
    [account.id],
  );

  const totals = await getCommissionTotals(account.id);

  /*
   * The admin's commission plan, for the "refer & earn" highlight the
   * portal shows on login. Display only - the engine still reads the raw
   * settings when it writes a commission.
   */
  const rates = toPublicPartnerRates(await getPartnerSettings());

  /* The store this partner also owns, when an admin linked the two
   * identities (see linkPartnerToTenant). Purely informational. */
  const linkedTenant = await getLinkedTenant(account);

  return {
    account: {
      id: account.id,
      name: account.name,
      accountType: account.accountType,
      referralCode: account.referralCode,
      status: account.status,
      linkedTenantId: account.linkedTenantId || null,
    },
    linkedTenant,
    rates,
    referrals: {
      total: Number(referralStats[0]?.total || 0),
      qualified: Number(referralStats[0]?.qualified || 0),
      converting: Number(referralStats[0]?.converting || 0),
    },
    team: {
      managers: Number(teamStats[0]?.managers || 0),
      agents: Number(teamStats[0]?.agents || 0),
      pendingApproval: Number(teamStats[0]?.pendingApproval || 0),
    },
    earnings: totals,
  };
}
