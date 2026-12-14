/*
 * Attributing a merchant to the partner or agent whose code they used.
 */
import { v4 as uuid } from "uuid";
import { getDb, ensureSchema } from "../core/mongodb.js";
import { normalizePhone, cleanText, getPartnerAccountByCode } from "./partner-accounts.js";
import { getPartnerSettings } from "./partner-settings.js";

export const REFERRAL_STATUSES = ["pending", "qualified", "rejected"];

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
