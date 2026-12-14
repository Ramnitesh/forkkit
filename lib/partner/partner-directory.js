/*
 * Listing accounts, teams and referred merchants for the dashboards.
 */
import { getDb, ensureSchema } from "../core/mongodb.js";
import { PARTNER_ACCOUNT_TYPES, PARTNER_STATUSES, cleanText, mapAccount } from "./partner-accounts.js";

/**
 * Everyone a given account is allowed to see, scoped by role:
 *   partner → the whole team
 *   manager → themselves + agents they recruited
 *   agent   → themselves
 */
export async function getVisibleTeam(account) {
  await ensureSchema();

  if (!account) return [];

  const db = getDb();

  if (account.accountType === "partner") {
    const { rows } = await db.query(
      `
        SELECT * FROM partner_accounts
        WHERE "teamOwnerId" = $1
           OR id = $1
        ORDER BY "createdAt" DESC
      `,
      [account.id],
    );

    return rows.map(mapAccount);
  }

  if (account.accountType === "manager") {
    const { rows } = await db.query(
      `
        SELECT * FROM partner_accounts
        WHERE id = $1
           OR "managerId" = $1
        ORDER BY "createdAt" DESC
      `,
      [account.id],
    );

    return rows.map(mapAccount);
  }

  return [account];
}

export async function listPartnerAccounts({
  status = null,
  accountType = null,
  search = null,
  limit = 200,
  offset = 0,
} = {}) {
  await ensureSchema();

  const db = getDb();

  const conditions = [];
  const values = [];

  let index = 1;

  if (status && PARTNER_STATUSES.includes(status)) {
    conditions.push(`status = $${index}`);
    values.push(status);
    index += 1;
  }

  if (accountType && PARTNER_ACCOUNT_TYPES.includes(accountType)) {
    conditions.push(`"accountType" = $${index}`);
    values.push(accountType);
    index += 1;
  }

  const cleanSearch = cleanText(search, 120);

  if (cleanSearch) {
    conditions.push(
      `(name ILIKE $${index} OR phone ILIKE $${index} OR UPPER("referralCode") LIKE UPPER($${index}))`,
    );
    values.push(`%${cleanSearch}%`);
    index += 1;
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const safeLimit = Math.min(500, Math.max(1, Number(limit) || 200));
  const safeOffset = Math.max(0, Number(offset) || 0);

  const { rows } = await db.query(
    `
      SELECT
        pa.*,
        (
          SELECT t.name FROM tenants t WHERE t.id = pa."linkedTenantId" LIMIT 1
        ) AS "linkedTenantName"
      FROM partner_accounts pa
      ${where}
      ORDER BY pa."createdAt" DESC
      LIMIT $${index} OFFSET $${index + 1}
    `,
    [...values, safeLimit, safeOffset],
  );

  const { rows: countRows } = await db.query(
    `SELECT COUNT(*)::integer AS count FROM partner_accounts ${where}`,
    values,
  );

  return {
    accounts: rows.map(mapAccount),
    total: Number(countRows[0]?.count || 0),
  };
}

/**
 * The admin-side view of the partner program: every team owner, the
 * people they recruited, and the merchants each of them brought in.
 *
 * The admin needs to answer "who in this partner's org actually referred
 * that merchant" without opening six screens, so the tree comes back in
 * one payload:
 *
 *   teams[] -> {
 *     partner,               the team owner
 *     members[] -> {         managers and agents under them
 *       account,
 *       referrals[]          merchants attributed to this member
 *     },
 *     referrals[]            merchants attributed to the partner directly
 *   }
 *
 * A referral is filed under the account that actually earned it: the
 * agent when there is one, otherwise the partner themselves.
 */
export async function listPartnerTeamsWithReferrals({ limit = 200 } = {}) {
  await ensureSchema();

  const db = getDb();

  const safeLimit = Math.min(500, Math.max(1, Number(limit) || 200));

  const { rows: partnerRows } = await db.query(
    `
      SELECT * FROM partner_accounts
      WHERE "accountType" = 'partner'
      ORDER BY "createdAt" DESC
      LIMIT $1
    `,
    [safeLimit],
  );

  const partners = partnerRows.map(mapAccount);

  if (!partners.length) return { teams: [] };

  const partnerIds = partners.map((partner) => partner.id);

  /* Everyone who belongs to one of these teams. */
  const { rows: memberRows } = await db.query(
    `
      SELECT * FROM partner_accounts
      WHERE "teamOwnerId" = ANY($1::text[])
      ORDER BY "accountType" DESC, "createdAt" ASC
    `,
    [partnerIds],
  );

  /* Every merchant referral that touches one of these teams. */
  const { rows: referralRows } = await db.query(
    `
      SELECT
        mr.*,
        t.name AS "tenantName",
        t.slug AS "tenantSlug",
        a.name AS "accountName",
        a."accountType" AS "accountType"
      FROM merchant_referrals mr
      LEFT JOIN tenants t ON t.id = mr."tenantId"
      LEFT JOIN partner_accounts a ON a.id = mr."accountId"
      WHERE mr."teamOwnerId" = ANY($1::text[])
         OR mr."accountId" = ANY($1::text[])
      ORDER BY mr."createdAt" DESC
    `,
    [partnerIds],
  );

  const mapReferral = (row) => ({
    id: row.id,
    tenantId: row.tenantId,
    tenantName: row.tenantName || null,
    tenantSlug: row.tenantSlug || null,
    accountId: row.accountId,
    accountName: row.accountName || null,
    accountType: row.accountType || null,
    agentAccountId: row.agentAccountId || null,
    teamOwnerId: row.teamOwnerId || null,
    managerId: row.managerId || null,
    referralCode: row.referralCode || null,
    channel: row.channel || null,
    status: row.status,
    firstPaymentAt: row.firstPaymentAt || null,
    createdAt: row.createdAt,
  });

  const referrals = referralRows.map(mapReferral);

  const teamOwnerOf = (row) =>
    row.teamOwnerId || (row.accountType === "partner" ? row.id : null);

  const teams = partners.map((partner) => {
    const members = memberRows
      .filter((row) => teamOwnerOf(row) === partner.id)
      .map((row) => {
        const account = mapAccount(row);

        return {
          account,
          referrals: referrals.filter(
            (referral) =>
              referral.agentAccountId === account.id ||
              referral.accountId === account.id,
          ),
        };
      });

    /* Merchants the partner brought in personally. */
    const directReferrals = referrals.filter(
      (referral) =>
        referral.accountId === partner.id &&
        !referral.agentAccountId &&
        !members.some((member) => member.account.id === referral.accountId),
    );

    return {
      partner,
      members,
      referrals: directReferrals,
    };
  });

  return { teams };
}

/**
 * Referred merchants visible to one account, plus the attributed
 * account's display name so the dashboard can show "who brought this
 * store in".
 */
export async function listReferralsForAccount(account, { limit = 200 } = {}) {
  await ensureSchema();

  if (!account) return [];

  const db = getDb();

  let where;
  let values;

  if (account.accountType === "partner") {
    where = `mr."teamOwnerId" = $1 OR mr."accountId" = $1`;
    values = [account.id];
  } else if (account.accountType === "manager") {
    where = `mr."managerId" = $1 OR mr."accountId" = $1`;
    values = [account.id];
  } else {
    where = `mr."accountId" = $1`;
    values = [account.id];
  }

  const safeLimit = Math.min(500, Math.max(1, Number(limit) || 200));

  const { rows } = await db.query(
    `
      SELECT
        mr.*,
        t.name AS "tenantName",
        t.slug AS "tenantSlug",
        a.name AS "accountName",
        a."accountType" AS "accountType"
      FROM merchant_referrals mr
      LEFT JOIN tenants t ON t.id = mr."tenantId"
      LEFT JOIN partner_accounts a ON a.id = mr."accountId"
      WHERE ${where}
      ORDER BY mr."createdAt" DESC
      LIMIT $2
    `,
    [...values, safeLimit],
  );

  return rows.map((row) => ({
    id: row.id,
    tenantId: row.tenantId,
    tenantName: row.tenantName || null,
    tenantSlug: row.tenantSlug || null,
    tenantPlan: row.tenantPlan || null,
    tenantCreatedAt: row.tenantCreatedAt || null,
    accountId: row.accountId,
    accountName: row.accountName || null,
    accountType: row.accountType || null,
    agentAccountId: row.agentAccountId || null,
    teamOwnerId: row.teamOwnerId || null,
    referralCode: row.referralCode || null,
    channel: row.channel || null,
    status: row.status,
    firstPaymentAt: row.firstPaymentAt || null,
    createdAt: row.createdAt,
  }));
}
