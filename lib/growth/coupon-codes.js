/* =========================================================
   PLATFORM COUPON CODES

   The `coupon_codes` table is platform-global: an admin creates a
   code (percent or fixed, capped uses, optional expiry) and a business
   redeems it against a bill. Two bills exist - the plan checkout and
   the feature payment panel - and both must price a code exactly the
   same way, so the discount math lives here rather than in either
   route.

   `amount` is what the tenant actually owes after the discount; it is
   never allowed below zero, and a percent value is clamped to 100.
   ========================================================= */

import { getDb } from "../core/mongodb.js";

/**
 * Price a coupon code against a base amount.
 *
 * Returns null when the code is unknown, inactive, expired or out of
 * uses - the caller turns that into the tenant-facing "invalid code"
 * error, so this function never throws for a bad code.
 *
 * Returns { code, discountType, discountValue, discountAmount, amount }.
 */
export async function getCouponDiscount(code, baseAmount, db = getDb()) {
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
      FROM coupon_codes
      WHERE code = $1
        AND active = true
        AND ("expiresAt" IS NULL OR "expiresAt"::timestamptz > NOW())
        AND ("maxUses" IS NULL OR "usedCount" < "maxUses")
      LIMIT 1
    `,
    [normalizedCode],
  );

  const coupon = result.rows[0];
  if (!coupon) return null;

  const base = Number(baseAmount || 0);
  const value = Number(coupon.discountValue || 0);

  const discountAmount =
    coupon.discountType === "fixed"
      ? Math.min(value, base)
      : Math.min(base, (base * Math.min(value, 100)) / 100);

  return {
    code: coupon.code,
    discountType: coupon.discountType,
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
export async function recordCouponUse(code, db = getDb()) {
  if (!code) return;

  await db.query(
    `UPDATE coupon_codes SET "usedCount" = "usedCount" + 1 WHERE code = $1`,
    [String(code).trim().toUpperCase()],
  );
}
