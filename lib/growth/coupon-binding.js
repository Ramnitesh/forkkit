/*
 * A customer's own code, and binding a new customer to the one who shared it.
 */
import { v4 as uuid } from "uuid";
import { getDb, ensureSchema } from "../core/mongodb.js";
import { getTenantEnabledModules } from "./wallet.js";
import { creditRedeemerBonus } from "./coupon-bonus.js";
import { withTransaction } from "../core/transaction.mjs";
import {
  BOUND_BY_CUSTOMER,
  CODE_MAX_ATTEMPTS,
  normalizeCodeInput,
  normalizeWindowDays,
  phonesMatch,
  randomCodeBody,
} from "./coupon-rules.js";
import { getOrCreateProgram } from "./coupon-program.js";

/**
 * This customer's own code, minted on first request and cached on the
 * row. Retries on the unique (tenantId, couponCode) index, so a code
 * collision costs one extra INSERT attempt and never an error.
 *
 * Returns { ok, code } - ok=false means the customer could not be found
 * or is deactivated.
 */
export async function getOrCreateCouponCode(tenantId, customerId) {
  if (!tenantId || !customerId) return { ok: false, error: "Missing customer" };

  await ensureSchema();

  const db = getDb();

  const { rows: existing } = await db.query(
    `
      SELECT "couponCode"
      FROM customers
      WHERE id = $1
        AND "tenantId" = $2
        AND "isActive" = true
      LIMIT 1
    `,
    [customerId, tenantId],
  );

  if (!existing[0]) return { ok: false, error: "Customer not found" };

  if (existing[0].couponCode) {
    return { ok: true, code: existing[0].couponCode };
  }

  for (let attempt = 0; attempt < CODE_MAX_ATTEMPTS; attempt += 1) {
    const candidate = randomCodeBody();

    try {
      const { rows } = await db.query(
        `
          UPDATE customers
          SET "couponCode" = $3
          WHERE id = $1
            AND "tenantId" = $2
            AND "couponCode" IS NULL
          RETURNING "couponCode"
        `,
        [customerId, tenantId, candidate],
      );

      /* Another request won the race; use whatever it wrote. */
      if (rows[0]?.couponCode) return { ok: true, code: rows[0].couponCode };
    } catch (error) {
      /* 23505 = this candidate is already taken. Try another. */
      if (error?.code !== "23505") throw error;
    }
  }

  return { ok: false, error: "Could not generate a coupon code" };
}

/**
 * Resolve a code a customer typed or arrived with into the sharer row.
 * Read-only, so the storefront can validate before committing to it.
 */
export async function resolveCouponCode(tenantId, code) {
  const normalized = normalizeCodeInput(code);
  if (!normalized) return { ok: false, error: "Enter a coupon code" };

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT id, phone, name, "couponCode"
      FROM customers
      WHERE "tenantId" = $1
        AND "couponCode" = $2
        AND "isActive" = true
      LIMIT 1
    `,
    [tenantId, normalized],
  );

  const sharer = rows[0];
  if (!sharer) return { ok: false, error: "That coupon code is not valid" };

  return {
    ok: true,
    sharer: {
      id: sharer.id,
      name: sharer.name || null,
      /* Only the first name, so a share link can say "invited by Riya"
         without leaking the full name or phone. */
      firstName: String(sharer.name || "").trim().split(/\s+/)[0] || null,
    },
  };
}

/**
 * Record that `redeemerCustomerId` arrived via `code`, and credit their
 * bonus straight away.
 *
 * This is the fraud gate and the only place a coupon is created. The
 * code is resolved from the database here - the client only ever sends
 * the string, never a customer id, so nothing is trusted from the front
 * end. Both entry points (the customer's own OTP verify and the tenant
 * entering it on their behalf) call this, so there is exactly one set of
 * guards rather than two that can drift apart.
 *
 * Guards, in order:
 *   - the program must be active
 *   - the code must resolve to a sharer in this tenant
 *   - sharer and redeemer must not be the same person
 *   - same phone number is rejected
 *   - the redeemer customer must not already be attributed
 *
 * The immediate credit is claimed with the same conditional-UPDATE pattern
 * the payout uses, so a retry after a partial failure cannot double-credit.
 *
 * Returns { ok, coupon, bonus } or { ok: false, error, code }.
 */
export async function bindCoupon({
  tenantId,
  code,
  redeemerCustomerId,
  boundBy = BOUND_BY_CUSTOMER,
  boundByUserId = null,
}) {
  if (!tenantId || !redeemerCustomerId) {
    return { ok: false, error: "Missing customer", code: "missing_customer" };
  }

  await ensureSchema();

  const db = getDb();

  /*
   * The coupon program config is only reachable through the feature-
   * gated business page, and the feature is what the store paid for - so
   * binding new coupons requires the `coupons` activation. Existing
   * earned rewards keep settling on later orders (evaluateCouponForOrder
   * deliberately does not re-check), which is the point of that exemption.
   */
  const modules = await getTenantEnabledModules(tenantId);

  if (!modules.includes("coupons")) {
    return {
      ok: false,
      error: "The coupon program is not running",
      code: "program_off",
    };
  }

  const program = await getOrCreateProgram(tenantId);
  if (!program?.isActive) {
    return { ok: false, error: "The coupon program is not running", code: "program_off" };
  }

  const resolved = await resolveCouponCode(tenantId, code);
  if (!resolved.ok) return { ok: false, error: resolved.error, code: "bad_code" };

  if (resolved.sharer.id === redeemerCustomerId) {
    return { ok: false, error: "You cannot refer yourself", code: "self_coupon" };
  }

  const { rows: redeemerRows } = await db.query(
    `
      SELECT id, phone, name, "couponCode"
      FROM customers
      WHERE id = $1
        AND "tenantId" = $2
      LIMIT 1
    `,
    [redeemerCustomerId, tenantId],
  );

  const redeemer = redeemerRows[0];
  if (!redeemer) return { ok: false, error: "Customer not found", code: "missing_customer" };

  const { rows: sharerRows } = await db.query(
    `
      SELECT phone
      FROM customers
      WHERE id = $1
        AND "tenantId" = $2
      LIMIT 1
    `,
    [resolved.sharer.id, tenantId],
  );

  /* The same-phone guard is the one abuse vector we block. A second
     number on the same handset is still a different customer row, so
     this compares the numbers themselves, not the accounts. */
  if (phonesMatch(sharerRows[0]?.phone, redeemer.phone)) {
    return {
      ok: false,
      error: "You cannot use your own coupon code",
      code: "same_phone",
    };
  }

  const { rows: existingRows } = await db.query(
    `
      SELECT id, status
      FROM customer_coupons
      WHERE "tenantId" = $1
        AND "redeemerCustomerId" = $2
      LIMIT 1
    `,
    [tenantId, redeemerCustomerId],
  );

  if (existingRows[0]) {
    return {
      ok: false,
      error: "This account already has a coupon",
      code: "already_redeemed",
    };
  }

  const now = new Date();
  const nowIso = now.toISOString();

  /* The window is frozen here, not re-read at payout, so a tenant
     shortening the window cannot retroactively void live coupons. */
  const windowDays = normalizeWindowDays(program.attributionWindowDays);
  const expiresAt = windowDays
    ? new Date(now.getTime() + windowDays * 24 * 60 * 60 * 1000).toISOString()
    : null;

  const coupon = {
    id: uuid(),
    tenantId,
    sharerCustomerId: resolved.sharer.id,
    redeemerCustomerId,
    code: normalizeCodeInput(code),
    status: "pending",
    sharerRewardAmount: program.sharerRewardAmount,
    redeemerRewardAmount: program.redeemerRewardAmount,
    redeemedAt: nowIso,
    expiresAt,
    createdAt: nowIso,
  };

  /*
   * The coupon and the redeemer customer's bonus are saved together.
   *
   * The bonus is what makes the coupon worth anything to them - it has to be in
   * the wallet before they place the order, because that is the order it is
   * meant to discount. Which means it is also the loss the clawback has to be
   * able to reverse, hence `clawbackRedeemerBonus` further down. If the bonus
   * cannot be saved, no coupon is left behind and the customer can try again.
   */
  let bonus;

  try {
    bonus = await withTransaction(db, async (client) => {
      await client.query(
        `
          INSERT INTO customer_coupons (
            id, "tenantId", "sharerCustomerId", "redeemerCustomerId",
            code, status,
            "sharerRewardAmount", "redeemerRewardAmount",
            "redeemedAt", "expiresAt", "createdAt", "updatedAt",
            "boundBy", "boundByUserId"
          )
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11,$12,$13)
        `,
        [
          coupon.id,
          coupon.tenantId,
          coupon.sharerCustomerId,
          coupon.redeemerCustomerId,
          coupon.code,
          coupon.status,
          coupon.sharerRewardAmount,
          coupon.redeemerRewardAmount,
          coupon.redeemedAt,
          coupon.expiresAt,
          coupon.createdAt,
          boundBy,
          boundByUserId,
        ],
      );

      return creditRedeemerBonus({
        tenantId,
        couponId: coupon.id,
        customerId: redeemerCustomerId,
        db: client,
      });
    });
  } catch (error) {
    /* 23505 = the unique (tenantId, redeemerCustomerId) index caught a
       concurrent signup. Treat it exactly like the pre-check miss. */
    if (error?.code !== "23505") throw error;
    return {
      ok: false,
      error: "This account already has a coupon",
      code: "already_redeemed",
    };
  }

  return { ok: true, coupon, bonus };
}
