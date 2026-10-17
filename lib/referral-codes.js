/* =========================================================
   PLATFORM REFERRAL CODES

   The `referral_codes` table is platform-global: an admin creates a
   code (percent or fixed, capped uses, optional expiry) and a business
   redeems it against a bill. Two bills exist — the plan checkout and
   the feature payment panel — and both must price a code exactly the
   same way, so the discount math lives here rather than in either
   route.

   `amount` is what the tenant actually owes after the discount; it is
   never allowed below zero, and a percent value is clamped to 100.
   ========================================================= */

import { getDb } from "./mongodb.js";

/**
 * Price a referral code against a base amount.
 *
 * Returns null when the code is unknown, inactive, expired or out of
 * uses — the caller turns that into the tenant-facing "invalid code"
 * error, so this function never throws for a bad code.
 *
 * Returns { code, discountType, discountValue, discountAmount, amount }.
 */
export async function getReferralDiscount(code, baseAmount, db = getDb()) {
  const normalizedCode = String(code || "")
    .trim()
    .toUpperCase();

  if (!normalizedCode) return null;

  const result = await db.query(
    `
      SELECT
        code,
        "discountType" AS "discountType",
        "discountValue" AS "discountValue",
        "maxUses" AS "maxUses",
        "usedCount" AS "usedCount",
        "expiresAt" AS "expiresAt"
      FROM referral_codes
      WHERE code = $1
        AND active = true
        AND ("expiresAt" IS NULL OR "expiresAt"::timestamptz > NOW())
        AND ("maxUses" IS NULL OR "usedCount" < "maxUses")
      LIMIT 1
    `,
    [normalizedCode],
  );

  const referral = result.rows[0];
  if (!referral) return null;

  const base = Number(baseAmount || 0);
  const value = Number(referral.discountValue || 0);

  const discountAmount =
    referral.discountType === "fixed"
      ? Math.min(value, base)
      : Math.min(base, (base * Math.min(value, 100)) / 100);

  return {
    code: referral.code,
    discountType: referral.discountType,
    discountValue: value,
    discountAmount: Math.round(discountAmount * 100) / 100,
    amount: Math.max(0, Math.round((base - discountAmount) * 100) / 100),
  };
}

/**
 * Mark one redemption of a code.
 *
 * Called only after the payment request row that spent it has been
 * written, so a failed insert never burns a use.
 */
export async function recordReferralUse(code, db = getDb()) {
  if (!code) return;

  await db.query(
    `UPDATE referral_codes SET "usedCount" = "usedCount" + 1 WHERE code = $1`,
    [String(code).trim().toUpperCase()],
  );
}
