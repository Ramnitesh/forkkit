/*
 * Joining the program: partner applications and team recruitment.
 */
import crypto from "crypto";
import { v4 as uuid } from "uuid";
import { getDb, ensureSchema } from "../core/mongodb.js";
import {
  PARTNER_ACCOUNT_TYPES,
  normalizePhone,
  cleanText,
  mapAccount,
  getPartnerAccountByPhone,
  findTenantForOwnerPhone,
  linkPartnerToTenant,
} from "./partner-accounts.js";
import { getPartnerSettings } from "./partner-settings.js";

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

  if (!cleanPhone) {
    return { ok: false, error: "Enter a valid phone number." };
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

  if (!cleanPhone) {
    return { ok: false, error: "Enter a valid phone number." };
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

    /* Knowing someone's number is not enough to move them out of another
     * team: their later referrals would pay whoever took them. */
    if (existing.teamOwnerId && existing.teamOwnerId !== rootId) {
      return {
        ok: false,
        error:
          "This number is already part of another partner team. Please contact the Indocia team.",
      };
    }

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
