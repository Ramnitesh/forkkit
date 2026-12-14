/*
 * Partner accounts: the row shape, lookups, the link to a store the partner
 * owns, and the admin's approve, reject and suspend actions.
 */
import { getDb, ensureSchema } from "../core/mongodb.js";
import { normalizePhone as normalizeE164, phoneLookupValues } from "../core/phone.js";

export const PARTNER_ACCOUNT_TYPES = ["partner", "manager", "agent"];

export const PARTNER_STATUSES = [
  "pending_approval",
  "active",
  "suspended",
  "rejected",
];

export function normalizePhone(value) {
  return normalizeE164(value);
}

export function cleanText(value, max = 200) {
  return String(value ?? "")
    .trim()
    .slice(0, max);
}

export function mapAccount(row) {
  if (!row) return null;

  return {
    id: row.id,
    phone: row.phone,
    name: row.name || null,
    email: row.email || null,
    accountType: row.accountType,
    teamOwnerId: row.teamOwnerId || null,
    managerId: row.managerId || null,
    recruitedBy: row.recruitedBy || null,
    referralCode: row.referralCode,
    status: row.status,
    linkedTenantId: row.linkedTenantId || null,
    linkedTenantName: row.linkedTenantName || null,
    payoutMethod: row.payoutMethod || null,
    payoutDetails: row.payoutDetails || null,
    approvedAt: row.approvedAt || null,
    suspendedReason: row.suspendedReason || null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function getPartnerAccountById(id) {
  if (!id) return null;

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `SELECT * FROM partner_accounts WHERE id = $1 LIMIT 1`,
    [id],
  );

  return mapAccount(rows[0]);
}

export async function getPartnerAccountByPhone(phone) {
  const clean = normalizePhone(phone);

  if (!clean) return null;

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `SELECT * FROM partner_accounts WHERE phone = ANY($1::text[]) LIMIT 1`,
    [phoneLookupValues(phone)],
  );

  return mapAccount(rows[0]);
}

export async function getPartnerAccountByCode(code) {
  const clean = cleanText(code, 24).toUpperCase();

  if (!clean) return null;

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `SELECT * FROM partner_accounts WHERE UPPER("referralCode") = $1 LIMIT 1`,
    [clean],
  );

  return mapAccount(rows[0]);
}

/** The owner `users` row of a tenant, if any. */
export async function findTenantOwner(tenantId) {
  if (!tenantId) return null;

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT id, "tenantId", name, email, phone, role
      FROM users
      WHERE "tenantId" = $1
        AND role = 'owner'
      ORDER BY (phone IS NOT NULL) DESC
      LIMIT 1
    `,
    [tenantId],
  );

  return rows[0] || null;
}

/**
 * A tenant whose owner phone matches, used by the admin "add partner"
 * flow so an admin can turn a store owner into a partner on the same
 * number. Matches the owner's `users.phone`, never the partner table.
 */
export async function findTenantForOwnerPhone(phone) {
  const clean = normalizePhone(phone);

  if (!clean) return null;

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT t.id, t.slug, t.name, u.id AS "ownerUserId", u.phone AS "ownerPhone"
      FROM users u
      JOIN tenants t ON t.id = u."tenantId"
      WHERE u.phone = ANY($1::text[])
        AND u.role = 'owner'
      ORDER BY u.phone IS NOT NULL DESC
      LIMIT 1
    `,
    [phoneLookupValues(phone)],
  );

  return rows[0] || null;
}

/**
 * Record the two-way link between a partner account and the store it
 * owns. Idempotent; pass null to clear one side.
 */
export async function linkPartnerToTenant(accountId, tenantId) {
  await ensureSchema();

  const db = getDb();
  const now = new Date().toISOString();

  if (tenantId) {
    const { rows } = await db.query(
      `
        UPDATE partner_accounts
        SET "linkedTenantId" = $2, "updatedAt" = $3
        WHERE id = $1
        RETURNING *
      `,
      [accountId, tenantId, now],
    );

    if (!rows[0]) return { ok: false, error: "Partner account not found." };

    await db.query(`UPDATE tenants SET "partnerAccountId" = $2 WHERE id = $1`, [
      tenantId,
      accountId,
    ]);

    /* Also annotate the owner's user row, so the store dashboard can
     * offer "open partner portal" without a phone comparison. */
    await db.query(
      `UPDATE users SET "partnerAccountId" = $2 WHERE "tenantId" = $1 AND role = 'owner'`,
      [tenantId, accountId],
    );

    return { ok: true, account: mapAccount(rows[0]) };
  }

  const { rows } = await db.query(
    `
      UPDATE partner_accounts
      SET "linkedTenantId" = NULL, "updatedAt" = $2
      WHERE id = $1
      RETURNING *
    `,
    [accountId, now],
  );

  if (!rows[0]) return { ok: false, error: "Partner account not found." };

  await db.query(
    `UPDATE tenants SET "partnerAccountId" = NULL WHERE "partnerAccountId" = $1`,
    [accountId],
  );

  await db.query(
    `UPDATE users SET "partnerAccountId" = NULL WHERE "partnerAccountId" = $1`,
    [accountId],
  );

  return { ok: true, account: mapAccount(rows[0]) };
}

/** The store a partner account owns, for the portal's "you also own" note. */
export async function getLinkedTenant(account) {
  if (!account) return null;

  const tenantId = account.linkedTenantId;

  if (!tenantId) return null;

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `SELECT id, slug, name FROM tenants WHERE id = $1 LIMIT 1`,
    [tenantId],
  );

  return rows[0] || null;
}

export async function approvePartnerAccount(id, admin = null) {
  await ensureSchema();

  const db = getDb();

  const now = new Date().toISOString();

  const { rows } = await db.query(
    `
      UPDATE partner_accounts
      SET status = 'active',
          "approvedBy" = $2,
          "approvedAt" = $3,
          "suspendedReason" = NULL,
          "updatedAt" = $3
      WHERE id = $1
        AND status IN ('pending_approval', 'rejected', 'suspended')
      RETURNING *
    `,
    [id, admin?.userId || admin?.id || null, now],
  );

  if (!rows[0]) {
    return { ok: false, error: "Partner account not found." };
  }

  return { ok: true, account: mapAccount(rows[0]) };
}

export async function rejectPartnerAccount(id, reason = null) {
  await ensureSchema();

  const db = getDb();

  const now = new Date().toISOString();

  const { rows } = await db.query(
    `
      UPDATE partner_accounts
      SET status = 'rejected',
          "suspendedReason" = $2,
          "updatedAt" = $3
      WHERE id = $1
      RETURNING *
    `,
    [id, reason ? cleanText(reason, 300) : null, now],
  );

  if (!rows[0]) {
    return { ok: false, error: "Partner account not found." };
  }

  return { ok: true, account: mapAccount(rows[0]) };
}

export async function setPartnerAccountStatus(id, status, reason = null) {
  if (!PARTNER_STATUSES.includes(status)) {
    return { ok: false, error: "Unknown status." };
  }

  await ensureSchema();

  const db = getDb();

  const now = new Date().toISOString();

  const { rows } = await db.query(
    `
      UPDATE partner_accounts
      SET status = $2,
          "suspendedReason" = $3,
          "approvedAt" = CASE WHEN $2 = 'active' THEN COALESCE("approvedAt", $4) ELSE "approvedAt" END,
          "updatedAt" = $4
      WHERE id = $1
      RETURNING *
    `,
    [id, status, reason ? cleanText(reason, 300) : null, now],
  );

  if (!rows[0]) {
    return { ok: false, error: "Partner account not found." };
  }

  return { ok: true, account: mapAccount(rows[0]) };
}

/** Payout details a partner maintains for themselves. */
export async function updatePartnerPayoutDetails(
  id,
  { payoutMethod, payoutDetails },
) {
  await ensureSchema();

  const db = getDb();

  const now = new Date().toISOString();

  const { rows } = await db.query(
    `
      UPDATE partner_accounts
      SET "payoutMethod" = $2,
          "payoutDetails" = $3::jsonb,
          "updatedAt" = $4
      WHERE id = $1
      RETURNING *
    `,
    [
      id,
      payoutMethod ? cleanText(payoutMethod, 20) : null,
      payoutDetails ? JSON.stringify(payoutDetails) : null,
      now,
    ],
  );

  if (!rows[0]) {
    return { ok: false, error: "Partner account not found." };
  }

  return { ok: true, account: mapAccount(rows[0]) };
}
