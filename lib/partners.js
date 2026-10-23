import crypto from "crypto";
import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "./mongodb.js";

/* =========================================================
   PARTNERS & TEAMS

   The human layer of the partner program: who is in it, who
   recruited whom, and which merchant belongs to which partner.

   Three account types share one table:

     partner  - owns a team, earns the team-owner share and 20%
                on merchants they personally refer.
     manager  - recruited by a partner, may recruit agents; can
                also personally refer merchants at the agent rate.
     agent    - recruits merchants at the agent rate.

   Nobody here is a `users` row. Merchant logins are tenants-scoped;
   a partner or agent signs into the partner portal with the same
   phone-OTP flow and a separate token role.

   Attribution is deliberately first-touch and immutable: the
   merchant_referrals row is written once at signup and the UNIQUE
   constraint on "tenantId" makes that a database guarantee, not a
   convention. Everything downstream (commission splits, earnings,
   fraud checks) reads that one row.
   ========================================================= */

export const PARTNER_ACCOUNT_TYPES = ["partner", "manager", "agent"];

export const PARTNER_STATUSES = [
  "pending_approval",
  "active",
  "suspended",
  "rejected",
];

export const REFERRAL_STATUSES = ["pending", "qualified", "rejected"];

/** Conservative defaults; the platform admin can override every key. */
export const DEFAULT_PARTNER_SETTINGS = {
  /* Split of a commission. Defaults sum to 20% for agent-recruited
   * merchants and 20% for direct partner referrals. */
  directPartnerRate: 0.2,
  agentRate: 0.15,
  teamOwnerRate: 0.05,
  managerRate: 0,

  /* What earns commission at all. */
  commissionOnSubscriptions: true,
  commissionOnFeatures: true,
  excludedFeatureKeys: [],

  minPaymentAmount: 1,

  /* Rules. */
  attributionWindowDays: 30,
  qualificationHoldDays: 7,
  payoutMinimum: 100,
  requirePartnerApproval: true,
};

/* =========================================================
   HELPERS
========================================================= */

export function normalizePhone(value) {
  return String(value ?? "").replace(/\D/g, "");
}

/**
 * The referral cookie is written by the marketing signup page as
 * `CODE~<epochMs>` so the bind step can enforce the attribution window.
 * A plain `CODE` (an older cookie, or a hand-typed link) parses with a
 * null timestamp and is treated as fresh rather than expired.
 */
export function parseReferralCookie(raw) {
  const value = String(raw ?? "").trim();

  if (!value) return { code: null, clickedAt: null };

  const [codePart, stampPart] = value.split("~");

  const stamp = Number(stampPart);

  return {
    code: cleanText(codePart, 24).toUpperCase() || null,
    clickedAt: Number.isFinite(stamp) && stamp > 0 ? stamp : null,
  };
}

function cleanText(value, max = 200) {
  return String(value ?? "")
    .trim()
    .slice(0, max);
}

/**
 * A short, unambiguous, human-shareable code. Crockford-ish alphabet
 * drops I/O/0/1 so a code read off a screen and typed back has one
 * obvious reading. 8 chars of 32 = 40 bits; collisions are checked
 * against the DB before the code is ever handed out.
 */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomCode(length = 8) {
  const bytes = crypto.randomBytes(length);

  let out = "";

  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }

  return out;
}

async function generateUniqueReferralCode(db) {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const code = randomCode(8);

    /* eslint-disable no-await-in-loop */
    const { rows } = await db.query(
      `SELECT 1 FROM partner_accounts WHERE "referralCode" = $1 LIMIT 1`,
      [code],
    );

    if (!rows[0]) return code;
  }

  /* Practically unreachable; fail loudly rather than collide silently. */
  throw new Error("Could not generate a unique referral code.");
}

/** Merge stored settings over the defaults so a new key is never missing. */
export function mergePartnerSettings(stored) {
  const base = { ...DEFAULT_PARTNER_SETTINGS };

  if (stored && typeof stored === "object") {
    for (const key of Object.keys(base)) {
      if (stored[key] !== undefined && stored[key] !== null) {
        base[key] = stored[key];
      }
    }
  }

  base.excludedFeatureKeys = Array.isArray(base.excludedFeatureKeys)
    ? base.excludedFeatureKeys.map((key) => String(key))
    : [];

  return base;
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

/* =========================================================
   SETTINGS
========================================================= */

export async function getPartnerSettings() {
  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `SELECT settings FROM partner_commission_settings WHERE id = 'default' LIMIT 1`,
  );

  return mergePartnerSettings(rows[0]?.settings);
}

/**
 * Persist a partial settings patch. Only known keys are accepted, and
 * every numeric rate is clamped to [0, 1] so a typo of "20" cannot
 * write a 2000% commission.
 */
export async function updatePartnerSettings(patch, updatedBy = null) {
  await ensureSchema();

  const db = getDb();

  const current = await getPartnerSettings();

  const next = { ...current };

  const rateKeys = [
    "directPartnerRate",
    "agentRate",
    "teamOwnerRate",
    "managerRate",
  ];

  for (const key of rateKeys) {
    if (patch[key] !== undefined && patch[key] !== null && patch[key] !== "") {
      const value = Number(patch[key]);
      if (Number.isFinite(value)) {
        next[key] = Math.min(1, Math.max(0, value));
      }
    }
  }

  for (const key of [
    "commissionOnSubscriptions",
    "commissionOnFeatures",
    "requirePartnerApproval",
  ]) {
    if (patch[key] !== undefined && patch[key] !== null) {
      next[key] = Boolean(patch[key]);
    }
  }

  for (const key of ["minPaymentAmount", "payoutMinimum"]) {
    if (patch[key] !== undefined && patch[key] !== null && patch[key] !== "") {
      const value = Number(patch[key]);
      if (Number.isFinite(value) && value >= 0) next[key] = value;
    }
  }

  for (const key of ["attributionWindowDays", "qualificationHoldDays"]) {
    if (patch[key] !== undefined && patch[key] !== null && patch[key] !== "") {
      const value = Math.floor(Number(patch[key]));
      if (Number.isFinite(value) && value >= 0) next[key] = value;
    }
  }

  if (Array.isArray(patch.excludedFeatureKeys)) {
    next.excludedFeatureKeys = patch.excludedFeatureKeys
      .map((key) => cleanText(key, 80))
      .filter(Boolean);
  }

  await db.query(
    `
      UPDATE partner_commission_settings
      SET settings = $1::jsonb,
          "updatedBy" = $2,
          "updatedAt" = $3
      WHERE id = 'default'
    `,
    [JSON.stringify(next), updatedBy, new Date().toISOString()],
  );

  return next;
}

/* =========================================================
   LOOKUPS
========================================================= */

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
    `SELECT * FROM partner_accounts WHERE phone = $1 LIMIT 1`,
    [clean],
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

/* =========================================================
   STORE OWNER + PARTNER IDENTITIES

   A store owner and a partner are two different logins. The store
   login is a `users` row keyed by phone; the partner login is a
   `partner_accounts` row keyed by its own phone. The same number may
   own BOTH — the partner portal never consults `users`, and the store
   dashboard never consults `partner_accounts`, so the identities
   cannot collide.

   The link below records "this partner is also that tenant's owner",
   without either table copying the other's phone number.
========================================================= */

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
      WHERE u.phone = $1
        AND u.role = 'owner'
      ORDER BY u.phone IS NOT NULL DESC
      LIMIT 1
    `,
    [clean],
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

    await db.query(
      `UPDATE tenants SET "partnerAccountId" = $2 WHERE id = $1`,
      [tenantId, accountId],
    );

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

/* =========================================================
   REGISTRATION (partners)
========================================================= */

/**
 * A person applies to join the program as a partner (team owner).
 *
 * Whether the account goes live immediately or waits for an admin is
 * the `requirePartnerApproval` setting. Either way the account and its
 * referral code exist right away - the code simply does not attribute
 * anything until the account is active.
 */
export async function registerPartner({
  name,
  phone,
  email = null,
  payoutMethod = null,
  payoutDetails = null,
  tenantId = null,
  adminInvite = false,
}) {
  await ensureSchema();

  const db = getDb();

  const cleanPhone = normalizePhone(phone);
  const cleanName = cleanText(name, 120);

  if (cleanName.length < 2) {
    return { ok: false, error: "Enter your name." };
  }

  if (cleanPhone.length !== 10) {
    return { ok: false, error: "Enter a valid 10-digit phone number." };
  }

  const existing = await getPartnerAccountByPhone(cleanPhone);

  /*
   * If this phone also owns a store, link the two identities. The link
   * is an explicit pair of ids; neither table starts depending on the
   * other's phone number at read time. An admin can also pass a tenant
   * explicitly (they know which store they mean).
   */
  const linkTenantId =
    tenantId ||
    (await findTenantForOwnerPhone(cleanPhone).catch(() => null))?.id ||
    null;

  /*
   * One partner row per phone. Historically any hit here was rejected
   * with "A partner account already exists", which made it impossible
   * for an admin to turn a store owner into a partner on the number the
   * owner already used — e.g. the owner was added as an agent earlier,
   * or applied and was rejected. Instead we adopt that row: it keeps its
   * id, referral code and history.
   *
   * An admin invite promotes a member or revives a rejected application;
   * a public signup may only reuse an account that is already a partner.
   * Suspensions always need an explicit admin restore.
   */
  if (existing) {
    return promoteExistingPartnerAccount(existing, {
      name: cleanName,
      email,
      phone: cleanPhone,
      payoutMethod,
      payoutDetails,
      tenantId: linkTenantId,
      adminInvite,
    });
  }

  const { requirePartnerApproval } = await getPartnerSettings();

  const id = uuid();
  const referralCode = await generateUniqueReferralCode(db);
  const now = new Date().toISOString();
  const status = requirePartnerApproval ? "pending_approval" : "active";

  const { rows } = await db.query(
    `
      INSERT INTO partner_accounts (
        id, phone, name, email, "accountType",
        "teamOwnerId", "managerId", "recruitedBy",
        "referralCode", status, "payoutMethod", "payoutDetails",
        "approvedAt", "createdAt", "updatedAt"
      )
      VALUES ($1, $2, $3, $4, 'partner', NULL, NULL, NULL,
              $5, $6, $7, $8::jsonb, $9, $10, $10)
      RETURNING *
    `,
    [
      id,
      cleanPhone,
      cleanName,
      email ? cleanText(email, 160) : null,
      referralCode,
      status,
      payoutMethod ? cleanText(payoutMethod, 20) : null,
      payoutDetails ? JSON.stringify(payoutDetails) : null,
      status === "active" ? now : null,
      now,
    ],
  );

  const account = mapAccount(rows[0]);

  /* An admin adding a store owner as a partner passes the tenant, so
   * the two identities are explicitly linked from the start. */
  if (linkTenantId) {
    await linkPartnerToTenant(account.id, linkTenantId);
    account.linkedTenantId = linkTenantId;
  }

  return { ok: true, account };
}

/**
 * Adopt an existing partner_accounts row as a partner instead of
 * refusing the phone. Keeps the row's id and referral code (so any
 * commissions or team already attributed to it survive); refreshes the
 * name/email/payout details the caller supplied.
 *
 * If the row is already a partner, there is nothing to promote — the
 * call still succeeds so an admin can attach it to the owner's tenant.
 * A suspended row is a deliberate admin decision and is left alone.
 */
async function promoteExistingPartnerAccount(
  existing,
  {
    name,
    email,
    payoutMethod,
    payoutDetails,
    tenantId = null,
    adminInvite = false,
  },
) {
  if (existing.status === "suspended") {
    return {
      ok: false,
      error:
        "This phone number has a suspended partner account. Restore it instead of creating a new one.",
    };
  }

  /* A rejected application is a deliberate decision; a public re-apply
   * must not revive it. An admin invite can. */
  if (existing.status === "rejected" && !adminInvite) {
    return {
      ok: false,
      error:
        "This phone number's partner application was rejected. Please contact the Indocia team.",
    };
  }

  /* An existing manager/agent is already in someone's team. Letting a
   * public signup silently rewrite them into a partner would also let
   * them switch to the higher direct rate at will — so only an admin
   * invite may promote a team member. */
  if (existing.accountType !== "partner" && !adminInvite) {
    return {
      ok: false,
      error:
        "This number is already part of a partner team. Ask an Indocia admin to upgrade it to a partner account.",
    };
  }

  await ensureSchema();

  const db = getDb();
  const now = new Date().toISOString();

  /* Already a team owner: keep the role, codes and history untouched,
   * and only apply the link (plus any newly supplied profile details). */
  if (existing.accountType === "partner") {
    const account = { ...existing };

    if (tenantId) {
      const linked = await linkPartnerToTenant(existing.id, tenantId);

      if (linked.ok) Object.assign(account, linked.account);
    }

    return { ok: true, account, existing: true };
  }

  /* Promotion to a team owner detaches the member from any team they
   * were part of — a partner owns their own team, it is not inside
   * someone else's. */
  const { rows } = await db.query(
    `
      UPDATE partner_accounts
      SET "accountType" = 'partner',
          name = COALESCE($2, name),
          email = COALESCE($3, email),
          "teamOwnerId" = NULL,
          "managerId" = NULL,
          "recruitedBy" = NULL,
          status = CASE WHEN status = 'pending_approval' THEN status ELSE 'active' END,
          "payoutMethod" = COALESCE($4, "payoutMethod"),
          "payoutDetails" = COALESCE($5::jsonb, "payoutDetails"),
          "updatedAt" = $6
      WHERE id = $1
      RETURNING *
    `,
    [
      existing.id,
      name ? cleanText(name, 120) : null,
      email ? cleanText(email, 160) : null,
      payoutMethod ? cleanText(payoutMethod, 20) : null,
      payoutDetails ? JSON.stringify(payoutDetails) : null,
      now,
    ],
  );

  const account = mapAccount(rows[0]);

  /* Any agents/managers this person recruited now belong to THEIR team,
   * not the team of the partner they used to report to. Without this
   * the old team owner would keep earning on a team they no longer
   * own. */
  await db.query(
    `UPDATE partner_accounts SET "teamOwnerId" = $1, "updatedAt" = $2 WHERE "managerId" = $1`,
    [account.id, now],
  );

  if (tenantId) {
    const linked = await linkPartnerToTenant(account.id, tenantId);

    if (linked.ok) Object.assign(account, linked.account);
  }

  return { ok: true, account, promoted: true };
}

/* =========================================================
   ADMIN LIFECYCLE
========================================================= */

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

/* =========================================================
   TEAM RECRUITMENT

   Every active partner-role account can build a team: a partner
   recruits managers and agents, and a manager recruits managers and
   agents. That "manager may recruit managers" rule is what lets a
   store owner who registered a partner account behave exactly like a
   partner. An agent recruits nobody — they only bring in merchants.
   The new member is created `active` immediately (the recruiter
   vouches for them); only the top-level partner application waits on
   admin review.
========================================================= */

/**
 * The team-owner id a recruiter's members belong to. A partner is
 * their own team owner; anyone else (a manager) inherits the team
 * owner they were recruited under, which may be null for a
 * self-recruited owner-partner — in that case the manager IS their own
 * root, so their members point back at them.
 */
export function recruiterRootId(recruiter) {
  if (!recruiter) return null;
  if (recruiter.accountType === "partner") return recruiter.id;

  return recruiter.teamOwnerId || recruiter.id;
}

export async function createTeamMember({
  recruiter,
  accountType,
  name,
  phone,
  email = null,
}) {
  await ensureSchema();

  if (!recruiter) {
    return { ok: false, error: "Not signed in." };
  }

  if (
    !PARTNER_ACCOUNT_TYPES.includes(accountType) ||
    accountType === "partner"
  ) {
    return { ok: false, error: "Choose manager or agent." };
  }

  if (recruiter.status !== "active") {
    return { ok: false, error: "Your account is not active." };
  }

  /* Role rules: a partner and a manager both recruit; an agent does not. */
  if (recruiter.accountType === "agent") {
    return { ok: false, error: "Agents cannot add team members." };
  }

  const cleanPhone = normalizePhone(phone);
  const cleanName = cleanText(name, 120);

  if (cleanName.length < 2) {
    return { ok: false, error: "Enter the member's name." };
  }

  if (cleanPhone.length !== 10) {
    return { ok: false, error: "Enter a valid 10-digit phone number." };
  }

  /* Self-referral / duplicate guard. */
  if (cleanPhone === normalizePhone(recruiter.phone)) {
    return { ok: false, error: "You cannot add your own phone number." };
  }

  const db = getDb();

  const existing = await getPartnerAccountByPhone(cleanPhone);

  /*
   * One partner row per phone. If the number already has a row, treat
   * this as re-recruiting it into the caller's team rather than a dead
   * end: the row keeps its id, referral code and commission history,
   * and moves under this recruiter. An already-active partner is its
   * own team owner and must not be absorbed into someone else's team.
   */
  if (existing) {
    if (existing.id === recruiter.id) {
      return { ok: false, error: "You cannot add your own phone number." };
    }

    if (existing.accountType === "partner") {
      return {
        ok: false,
        error: "This number is already a partner with their own team.",
      };
    }

    if (existing.status === "suspended") {
      return {
        ok: false,
        error:
          "This phone number has a suspended partner account. Restore it first.",
      };
    }

    /* A manager recruiting a manager is what lets an owner-partner run a
     * full team; the attribution follows the recruiter's root. */
    const rootId = recruiterRootId(recruiter);

    const { rows: moved } = await db.query(
      `
        UPDATE partner_accounts
        SET "accountType" = $2,
            name = COALESCE($3, name),
            email = COALESCE($4, email),
            "teamOwnerId" = $5,
            "managerId" = $6,
            "recruitedBy" = $7,
            status = CASE WHEN status = 'pending_approval' THEN 'active' ELSE status END,
            "updatedAt" = $8
        WHERE id = $1
        RETURNING *
      `,
      [
        existing.id,
        accountType,
        cleanName,
        email ? cleanText(email, 160) : null,
        rootId,
        recruiter.accountType === "manager" ? recruiter.id : null,
        recruiter.id,
        new Date().toISOString(),
      ],
    );

    return { ok: true, account: mapAccount(moved[0]), adopted: true };
  }

  const teamOwnerId = recruiterRootId(recruiter);

  /* An agent recruited by a manager is attributed to that manager; everyone
   * else (managers, and agents a partner adds directly) has no manager. */
  const managerId = recruiter.accountType === "manager" ? recruiter.id : null;

  const id = uuid();
  const referralCode = await generateUniqueReferralCode(db);
  const now = new Date().toISOString();

  const { rows } = await db.query(
    `
      INSERT INTO partner_accounts (
        id, phone, name, email, "accountType",
        "teamOwnerId", "managerId", "recruitedBy",
        "referralCode", status, "approvedAt", "createdAt", "updatedAt"
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'active', $10, $10, $10)
      RETURNING *
    `,
    [
      id,
      cleanPhone,
      cleanName,
      email ? cleanText(email, 160) : null,
      accountType,
      teamOwnerId,
      managerId,
      recruiter.id,
      referralCode,
      now,
    ],
  );

  return { ok: true, account: mapAccount(rows[0]) };
}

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

/* =========================================================
   MERCHANT ATTRIBUTION
========================================================= */

/**
 * Bind a merchant to the partner/agent whose code they signed up with.
 *
 * Called from signup, so it must never throw: any failure returns
 * { ok: false } and the signup proceeds unattributed. The UNIQUE
 * constraint on tenantId means a repeat call for the same tenant is a
 * silent no-op via ON CONFLICT DO NOTHING.
 */
export async function bindMerchantReferral({
  tenantId,
  ownerPhone = null,
  code,
  clickedAt = null,
  channel = "code",
}) {
  try {
    await ensureSchema();

    const cleanCode = cleanText(code, 24).toUpperCase();

    if (!tenantId || !cleanCode) {
      return { ok: false, error: "Missing referral code." };
    }

    const account = await getPartnerAccountByCode(cleanCode);

    if (!account) {
      return { ok: false, error: "Unknown referral code." };
    }

    if (account.status !== "active") {
      return { ok: false, error: "This referral code is not active." };
    }

    /* Fraud: a partner/agent cannot refer their own merchant account. */
    const cleanOwnerPhone = normalizePhone(ownerPhone);

    if (cleanOwnerPhone && cleanOwnerPhone === normalizePhone(account.phone)) {
      return { ok: false, error: "Self-referral is not allowed." };
    }

    /*
     * Attribution window. The referrer's click time only travels with us
     * when the browser cookie carried it; a hand-typed code has none and
     * is accepted. A window of 0 (or less) disables the limit entirely.
     */
    if (clickedAt) {
      const settings = await getPartnerSettings();

      const windowDays = Number(settings.attributionWindowDays) || 0;

      const clickedMs =
        typeof clickedAt === "number" ? clickedAt : Date.parse(clickedAt);

      if (windowDays > 0 && Number.isFinite(clickedMs)) {
        const ageMs = Date.now() - clickedMs;

        if (ageMs > windowDays * 24 * 60 * 60 * 1000) {
          return {
            ok: false,
            expired: true,
            error: "This referral link has expired.",
          };
        }
      }
    }

    const db = getDb();

    /* If the referrer is a team owner themself, this is a direct
     * partner referral: account === owner, no agent in the chain. */
    const isDirect = account.accountType === "partner";

    const { rows } = await db.query(
      `
        INSERT INTO merchant_referrals (
          id, "tenantId", "accountId", "agentAccountId",
          "teamOwnerId", "managerId", channel, "referralCode",
          status, "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', $9)
        ON CONFLICT ("tenantId") DO NOTHING
        RETURNING *
      `,
      [
        uuid(),
        tenantId,
        account.id,
        isDirect ? null : account.id,
        isDirect ? account.id : account.teamOwnerId,
        isDirect ? null : account.managerId || null,
        cleanText(channel, 20) || "code",
        cleanCode,
        new Date().toISOString(),
      ],
    );

    return {
      ok: true,
      referral: rows[0] || null,
      attributed: Boolean(rows[0]),
    };
  } catch (error) {
    console.error("Merchant referral binding failed:", error);

    return { ok: false, error: "Referral could not be recorded." };
  }
}

export async function getMerchantReferral(tenantId) {
  if (!tenantId) return null;

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `SELECT * FROM merchant_referrals WHERE "tenantId" = $1 LIMIT 1`,
    [tenantId],
  );

  return rows[0] || null;
}

/**
 * The commission rates as the partner portal shows them: whole percentages
 * (numbers an admin recognises) plus the payout rules and qualifying
 * thresholds. Every money-critical field still comes from
 * `getPartnerSettings()` at commission time - this is display only.
 */
export function toPublicPartnerRates(settings) {
  const percent = (value) => Math.round(Number(value || 0) * 100);

  return {
    direct: percent(settings?.directPartnerRate),
    agent: percent(settings?.agentRate),
    teamOwner: percent(settings?.teamOwnerRate),
    manager: percent(settings?.managerRate),
    holdDays: Math.max(
      0,
      Math.floor(Number(settings?.qualificationHoldDays) || 0),
    ),
    payoutMinimum: Number(settings?.payoutMinimum) || 0,
    commissionOnSubscriptions: settings?.commissionOnSubscriptions !== false,
    commissionOnFeatures: settings?.commissionOnFeatures !== false,
  };
}

/** The display rates straight from the stored settings. */
export async function getPublicPartnerRates() {
  return toPublicPartnerRates(await getPartnerSettings());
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
        t."subscriptionPlan" AS "tenantPlan",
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

/**
 * The people who should be paid for a merchant referral, resolved to
 * { accountId, type, rateKey }. Kept in one place so the commission
 * engine and the admin preview agree on who gets what.
 */
export function resolveSplit(referral, settings) {
  const splits = [];

  if (!referral) return splits;

  const isDirect =
    !referral.agentAccountId || referral.accountId === referral.teamOwnerId;

  if (isDirect) {
    splits.push({
      accountId: referral.accountId,
      type: "direct",
      rate: Number(settings.directPartnerRate || 0),
    });

    return splits;
  }

  splits.push({
    accountId: referral.agentAccountId,
    type: "agent",
    rate: Number(settings.agentRate || 0),
  });

  if (referral.teamOwnerId) {
    splits.push({
      accountId: referral.teamOwnerId,
      type: "team_owner",
      rate: Number(settings.teamOwnerRate || 0),
    });
  }

  if (referral.managerId && Number(settings.managerRate || 0) > 0) {
    splits.push({
      accountId: referral.managerId,
      type: "manager",
      rate: Number(settings.managerRate || 0),
    });
  }

  return splits;
}
