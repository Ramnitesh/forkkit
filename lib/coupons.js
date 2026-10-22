/**
 * Customer Referral Rewards.
 *
 * A customer shares their personal code. When a brand-new customer signs
 * up with it - or a staff member enters it for them - a `customer_coupons`
 * row is created as 'pending' and the redeemer customer's bonus is credited
 * into their wallet straight away, so it can be spent on the very order that
 * earns the sharer their own reward. When that redeemer customer later
 * completes a paid, qualifying order or booking, the sharer is credited.
 *
 * The two sides settle at different moments on purpose: the redeemer customer's
 * bonus is the thing that makes the first order cheaper, so it has to exist
 * before that order is placed; the sharer's reward is the expensive side and
 * stays behind the "completed and paid" gate that stops a stream of throwaway
 * signups each collecting a payout.
 *
 * Bookings are `orders` rows with a booking mode, so orders and bookings
 * share one trigger - see `getRecordKind` in lib/record-access.js.
 *
 * Deliberate design notes:
 *
 * - Reward amounts are snapshotted onto the coupon row at bind time.
 *   Reading them off the program at payout time would let a tenant lower
 *   the reward and retroactively change what earlier coupons earned.
 *
 * - Payout idempotency uses two nullable `*CreditedAt` columns rather
 *   than one status. Each side is claimed with its own conditional
 *   UPDATE; no row back means that side already paid. Two columns let a
 *   half-finished payout retry just the missing side instead of risking a
 *   double credit on the side that succeeded.
 *
 * - `redeemerCreditedAt` and `redeemerClawbackedAt` describe the redeemer
 *   bonus's CURRENT state, not its history: the credit stamp is set while the
 *   customer is holding the money and the clawback clears it, while the
 *   clawback stamp is never cleared and is what makes the reversal
 *   idempotent. That split is deliberate - a clawed-back coupon has to look
 *   claimable again so a later qualification can restore it through the same
 *   credit path, without a separate restore function. The wallet ledger is
 *   where the history lives.
 *
 * - A single `status` cannot describe two independently-timed payouts. It
 *   tracks the coupon's lifecycle for the sharer's benefit; the redeemer
 *   customer's own state is read from `redeemerCreditedAt`. Anything
 *   inferring the redeemer side from `status` alone is wrong - at bind time
 *   the bonus has already moved while status is still 'pending'.
 *
 * - The clawback may overdraw the wallet, and that is intended. The bonus is
 *   spendable, so by the time an order is cancelled the customer may have
 *   used it elsewhere and the tenant is still owed the reversal. It is the
 *   only caller that passes `allowNegative`, and a negative balance needs no
 *   special handling - ordinary debits keep their balance guard, so wallet
 *   payment fails until the customer earns it back.
 *
 * - `evaluateCouponForOrder` deliberately does NOT check whether the
 *   tenant currently has the feature enabled. A coupon earned while the
 *   feature was active must still settle if the tenant lets it lapse and
 *   renews later, otherwise a subscription lapse silently confiscates
 *   rewards customers already qualified for. Feature gating stays on the
 *   config and UI paths.
 *
 * The decision functions live in lib/coupon-rules.js and are re-exported
 * here, so scripts/check-coupons.mjs can test them without dragging in the
 * database and the wallet ledger.
 *
 * Not in scope (decided): email-match fraud checks, monthly payout caps, and
 * clawback when an order is cancelled *after* the coupon already qualified
 * (the bonus is earned by then).
 */

import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "./mongodb.js";
import { applyWalletTransaction, getTenantEnabledModules } from "./wallet.js";

/*
 * The decision functions live in lib/coupon-rules.js, which imports nothing.
 * They are re-exported here so callers have one import site for the whole
 * module, while scripts/check-coupons.mjs can load the rules on their own.
 */
import {
  BOOKING_MODES,
  BOUND_BY_CUSTOMER,
  BOUND_BY_STAFF,
  CODE_ALPHABET,
  CODE_LENGTH,
  CODE_MAX_ATTEMPTS,
  DEFAULT_PROGRAM,
  ORDER_MODES,
  QUALIFIES_ON,
  REDEEMER_BONUS_REASON,
  REDEEMER_CLAWBACK_REASON,
  COUPON_WALLET_REASON,
  SETTLED_STATUSES,
  TERMINAL_STATUSES,
  availableRedeemerBonus,
  evaluateClawback,
  evaluateQualification,
  getRecordKind,
  isOrderPaid,
  isCouponExpired,
  normalizeAmount,
  normalizeCodeInput,
  normalizeQualifiesOn,
  normalizeWindowDays,
  phonesMatch,
  programAcceptsKind,
  randomCodeBody,
  shouldRestoreClawedBackBonus,
} from "./coupon-rules.js";

/** The feature key that gates this module in the Features catalog. */
export const COUPON_FEATURE_KEY = "coupons";

/** Coupon lifecycle. `qualified` means the order passed every check. */
export const COUPON_STATUSES = [
  "pending",
  "qualified",
  "credited",
  "expired",
  "rejected",
];

export {
  BOOKING_MODES,
  BOUND_BY_CUSTOMER,
  BOUND_BY_STAFF,
  CODE_ALPHABET,
  CODE_LENGTH,
  CODE_MAX_ATTEMPTS,
  DEFAULT_PROGRAM,
  ORDER_MODES,
  QUALIFIES_ON,
  REDEEMER_BONUS_REASON,
  REDEEMER_CLAWBACK_REASON,
  COUPON_WALLET_REASON,
  SETTLED_STATUSES,
  TERMINAL_STATUSES,
  availableRedeemerBonus,
  evaluateClawback,
  evaluateQualification,
  getRecordKind,
  isOrderPaid,
  isCouponExpired,
  normalizeAmount,
  normalizeCodeInput,
  normalizeQualifiesOn,
  normalizeWindowDays,
  phonesMatch,
  programAcceptsKind,
  randomCodeBody,
  shouldRestoreClawedBackBonus,
};

/* =========================================================
   PROGRAM SETTINGS
   ========================================================= */

/** Map a `coupon_programs` row to the API shape. */
function mapProgramRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenantId,
    isActive: Boolean(row.isActive),
    sharerRewardAmount: Number(row.sharerRewardAmount || 0),
    redeemerRewardAmount: Number(row.redeemerRewardAmount || 0),
    minOrderValue: Number(row.minOrderValue || 0),
    attributionWindowDays: Number(row.attributionWindowDays || 0),
    qualifiesOn: normalizeQualifiesOn(row.qualifiesOn),
    requirePaid: Boolean(row.requirePaid),
    createdAt: row.createdAt || null,
    updatedAt: row.updatedAt || null,
  };
}

/** The tenant's program, or null if they have never opened the panel. */
export async function getProgram(tenantId, db = null) {
  if (!tenantId) return null;
  await ensureSchema();

  const exec = db || getDb();

  const { rows } = await exec.query(
    `
      SELECT *
      FROM coupon_programs
      WHERE "tenantId" = $1
      LIMIT 1
    `,
    [tenantId],
  );

  return mapProgramRow(rows[0]);
}

/** The tenant's program, creating a defaults row on first use. */
export async function getOrCreateProgram(tenantId, db = null) {
  await ensureSchema();

  const existing = await getProgram(tenantId, db);
  if (existing) return existing;

  const exec = db || getDb();
  const now = new Date().toISOString();

  /* Two concurrent first-opens can race here; the unique index on
     tenantId decides the winner and the loser just re-reads. */
  await exec
    .query(
      `
        INSERT INTO coupon_programs (
          id, "tenantId", "isActive",
          "sharerRewardAmount", "redeemerRewardAmount",
          "minOrderValue", "attributionWindowDays",
          "qualifiesOn", "requirePaid", "createdAt", "updatedAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10)
        ON CONFLICT ("tenantId") DO NOTHING
      `,
      [
        uuid(),
        tenantId,
        DEFAULT_PROGRAM.isActive,
        DEFAULT_PROGRAM.sharerRewardAmount,
        DEFAULT_PROGRAM.redeemerRewardAmount,
        DEFAULT_PROGRAM.minOrderValue,
        DEFAULT_PROGRAM.attributionWindowDays,
        DEFAULT_PROGRAM.qualifiesOn,
        DEFAULT_PROGRAM.requirePaid,
        now,
      ],
    )
    .catch((error) => {
      /* 23505 = unique violation. Anything else is real. */
      if (error?.code !== "23505") throw error;
    });

  return getProgram(tenantId, db);
}

/**
 * Update the tenant's program settings.
 *
 * Only the keys present in `patch` are touched, and every one is clamped,
 * so a hand-crafted request cannot store a negative reward or a
 * non-numeric minimum.
 */
export async function saveProgram(tenantId, patch = {}) {
  await ensureSchema();

  await getOrCreateProgram(tenantId);

  const db = getDb();
  const setParts = [];
  const values = [];

  const push = (sql, value) => {
    values.push(value);
    setParts.push(`${sql} = $${values.length}`);
  };

  if (patch.isActive !== undefined) push('"isActive"', Boolean(patch.isActive));

  if (patch.sharerRewardAmount !== undefined) {
    push('"sharerRewardAmount"', normalizeAmount(patch.sharerRewardAmount));
  }

  if (patch.redeemerRewardAmount !== undefined) {
    push('"redeemerRewardAmount"', normalizeAmount(patch.redeemerRewardAmount));
  }

  if (patch.minOrderValue !== undefined) {
    push('"minOrderValue"', normalizeAmount(patch.minOrderValue));
  }

  if (patch.attributionWindowDays !== undefined) {
    push('"attributionWindowDays"', normalizeWindowDays(patch.attributionWindowDays));
  }

  if (patch.qualifiesOn !== undefined) {
    push('"qualifiesOn"', normalizeQualifiesOn(patch.qualifiesOn));
  }

  if (patch.requirePaid !== undefined) push('"requirePaid"', Boolean(patch.requirePaid));

  if (!setParts.length) return { ok: false, error: "Nothing to update" };

  values.push(new Date().toISOString());
  const updatedAtParam = `$${values.length}`;
  values.push(tenantId);

  await db.query(
    `
      UPDATE coupon_programs
      SET ${setParts.join(", ")}, "updatedAt" = ${updatedAtParam}
      WHERE "tenantId" = $${values.length}
    `,
    values,
  );

  return { ok: true, program: await getProgram(tenantId) };
}

/* =========================================================
   COUPON CODES
   ========================================================= */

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

/* =========================================================
   BINDING A COUPON
   ========================================================= */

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

  try {
    await db.query(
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

  /*
   * The redeemer customer's bonus, immediately.
   *
   * This is what makes the coupon worth anything to them - it has to be in
   * the wallet before they place the order, because that is the order it is
   * meant to discount. Which means it is also the loss the clawback has to be
   * able to reverse, hence `clawbackRedeemerBonus` further down.
   *
   * Claimed conditionally on `redeemerCreditedAt IS NULL` rather than credited
   * straight after the INSERT: if this function is retried, the second run
   * claims nothing and does not pay twice.
   */
  const bonus = await creditRedeemerBonus({
    tenantId,
    couponId: coupon.id,
    customerId: redeemerCustomerId,
    db,
  });

  return { ok: true, coupon, bonus };
}

/**
 * Put the redeemer customer's bonus into their wallet, exactly once.
 *
 * Shared by bind time and by the restore-after-clawback path, so both write
 * the same ledger reason and both are guarded the same way.
 *
 * The claim keys on `redeemerCreditedAt IS NULL` alone. The clawback clears
 * that column, so a clawed-back coupon becomes claimable again and this
 * same function restores it - no second write path to keep in step. It
 * cannot be reached twice for one bonus: bind calls it immediately after
 * inserting a brand-new row, and the restore path only runs for a coupon
 * whose status is already 'qualified'.
 */
async function creditRedeemerBonus({ tenantId, couponId, customerId, db = null }) {
  const exec = db || getDb();

  /*
   * `redeemerApplied` resets here rather than in the clawback, so this one
   * statement covers both a fresh bind and a restoration: whichever path
   * makes the money available again also makes all of it available. Leaving
   * the old total behind would restore a bonus that reads as already spent.
   */
  const { rows: claimed } = await exec.query(
    `
      UPDATE customer_coupons
      SET "redeemerCreditedAt" = $3,
          "redeemerApplied" = 0,
          "updatedAt" = $3
      WHERE id = $1
        AND "tenantId" = $2
        AND "redeemerCreditedAt" IS NULL
      RETURNING "redeemerRewardAmount", "redeemerCreditedAt"
    `,
    [couponId, tenantId, new Date().toISOString()],
  );

  if (!claimed[0]) return { credited: false };

  const amount = Number(claimed[0].redeemerRewardAmount || 0);

  if (!(amount > 0)) return { credited: false };

  const credit = await applyWalletTransaction({
    tenantId,
    customerId,
    type: "credit",
    amount,
    reason: REDEEMER_BONUS_REASON,
    db: exec,
  });

  if (!credit.ok) {
    /* Release the claim so a retry can try again, rather than leaving the
       bonus permanently unclaimable behind a stamped column. */
    await exec.query(
      `
        UPDATE customer_coupons
        SET "redeemerCreditedAt" = NULL, "updatedAt" = $3
        WHERE id = $1 AND "tenantId" = $2 AND "redeemerCreditedAt" = $4
      `,
      [couponId, tenantId, new Date().toISOString(), claimed[0].redeemerCreditedAt],
    );

    return { credited: false, error: credit.error };
  }

  return { credited: true, amount };
}

/* =========================================================
   QUALIFYING ON ORDER COMPLETION
   ========================================================= */

/**
 * Flip a pending coupon to 'qualified' if this order satisfies the
 * program's rules, and snapshot which order did it.
 *
 * Returns the updated coupon, or null when nothing applied. Null is the
 * normal case for the overwhelming majority of orders - this runs on every
 * completion - so it stays cheap and never throws for a business that
 * simply has no coupon program.
 */
export async function evaluateCouponForOrder({ tenantId, orderId }) {
  if (!tenantId || !orderId) return null;

  await ensureSchema();

  const db = getDb();

  const { rows: orderRows } = await db.query(
    `
      SELECT id, "customerId", mode, total, "paymentStatus", "paymentAmount"
      FROM orders
      WHERE id = $1
        AND "tenantId" = $2
      LIMIT 1
    `,
    [orderId, tenantId],
  );

  const order = orderRows[0];
  if (!order?.customerId) return null;

  const program = await getProgram(tenantId);
  if (!program) return null;

  /* Only touch coupons still waiting, so a re-completed order is a
     no-op rather than an error. */
  const { rows: couponRows } = await db.query(
    `
      SELECT *
      FROM customer_coupons
      WHERE "tenantId" = $1
        AND "redeemerCustomerId" = $2
        AND status = 'pending'
      LIMIT 1
    `,
    [tenantId, order.customerId],
  );

  const coupon = couponRows[0];
  if (!coupon) return null;

  const verdict = evaluateQualification({ program, coupon, order });
  if (!verdict.ok) return null;

  const nowIso = new Date().toISOString();

  /* The status guard in the WHERE is the lock: two concurrent
     completions cannot both move the row out of 'pending'. */
  const { rows: updated } = await db.query(
    `
      UPDATE customer_coupons
      SET status = 'qualified',
          "qualifyingOrderId" = $3,
          "qualifyingOrderType" = $4,
          "qualifyingOrderTotal" = $5,
          "qualifiedAt" = $6,
          "updatedAt" = $6
      WHERE id = $1
        AND "tenantId" = $2
        AND status = 'pending'
      RETURNING *
    `,
    [coupon.id, tenantId, order.id, verdict.kind, verdict.total, nowIso],
  );

  if (!updated[0]) return null;

  return mapCouponRow(updated[0]);
}

/**
 * Pay the sharer for a qualified coupon.
 *
 * Only the sharer: the redeemer customer's bonus was already credited at
 * bind time (see `bindCoupon`), because it has to exist before the order
 * they are about to place. This still handles that side defensively, so a
 * coupon whose bonus was clawed back and then qualified gets it restored -
 * but it will not pay a second time for one that already landed.
 *
 * Each side is claimed with its own conditional UPDATE before the wallet
 * write. The claim lands first inside a transaction so a crash between
 * the two leaves the un-credited side claimable and the credited side
 * settled - never the other way round.
 */
export async function creditCouponRewards(tenantId, couponId) {
  if (!tenantId || !couponId) return null;

  await ensureSchema();

  const db = getDb();
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `
        SELECT *
        FROM customer_coupons
        WHERE id = $1
          AND "tenantId" = $2
        LIMIT 1
        FOR UPDATE
      `,
      [couponId, tenantId],
    );

    const coupon = rows[0];
    if (!coupon || coupon.status !== "qualified") {
      await client.query("ROLLBACK");
      return null;
    }

    const nowIso = new Date().toISOString();
    const results = { sharer: false, redeemer: false };

    /* Sharer first - it is the promise the program makes. */
    if (!coupon.sharerCreditedAt && coupon.sharerCustomerId) {
      const amount = Number(coupon.sharerRewardAmount || 0);

      if (amount > 0) {
        const { rows: claimed } = await client.query(
          `
            UPDATE customer_coupons
            SET "sharerCreditedAt" = $3, "updatedAt" = $3
            WHERE id = $1
              AND "tenantId" = $2
              AND "sharerCreditedAt" IS NULL
            RETURNING id
          `,
          [couponId, tenantId, nowIso],
        );

        if (claimed[0]) {
          const credit = await applyWalletTransaction({
            tenantId,
            customerId: coupon.sharerCustomerId,
            type: "credit",
            amount,
            reason: COUPON_WALLET_REASON,
            orderId: coupon.qualifyingOrderId || null,
            db: client,
          });

          if (!credit.ok) throw new Error(credit.error || "Sharer credit failed");
          results.sharer = true;
        }
      }
    }

    /*
     * The redeemer customer's bonus normally landed at bind time, so this is
     * only the restore path: it was credited, then clawed back when an order
     * was cancelled, and the customer has now gone on to qualify properly.
     * Without it they would lose the reward for a coupon that worked.
     */
    if (
      shouldRestoreClawedBackBonus(coupon) &&
      Number(coupon.redeemerRewardAmount || 0) > 0
    ) {
      const restored = await creditRedeemerBonus({
        tenantId,
        couponId,
        customerId: coupon.redeemerCustomerId,
        db: client,
      });

      results.redeemer = Boolean(restored.credited);
    }

    /* 'credited' once both claimable sides are done. A coupon with a
       zero reward on one side still reaches 'credited' because that side
       had nothing to claim. */
    const { rows: finalRows } = await client.query(
      `
        SELECT * FROM customer_coupons WHERE id = $1 AND "tenantId" = $2
      `,
      [couponId, tenantId],
    );

    const final = finalRows[0];

    const sharerDone =
      Number(final.sharerRewardAmount || 0) <= 0 || Boolean(final.sharerCreditedAt);
    const redeemerDone =
      Number(final.redeemerRewardAmount || 0) <= 0 || Boolean(final.redeemerCreditedAt);

    if (sharerDone && redeemerDone) {
      await client.query(
        `
          UPDATE customer_coupons
          SET status = 'credited', "updatedAt" = $3
          WHERE id = $1 AND "tenantId" = $2 AND status = 'qualified'
        `,
        [couponId, tenantId, nowIso],
      );
    }

    await client.query("COMMIT");

    return {
      ok: true,
      couponId,
      credited: results,
      sharerAmount: Number(final.sharerRewardAmount || 0),
      redeemerAmount: Number(final.redeemerRewardAmount || 0),
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/**
 * The single entry point the order-completion hook calls.
 *
 * Qualifies the coupon, then pays it. Deliberately does not consult the
 * feature catalog: see the note at the top of this file about feature
 * expiry not confiscating earned rewards.
 */
export async function processCouponRewardForOrder(tenantId, orderId) {
  const coupon = await evaluateCouponForOrder({ tenantId, orderId });
  if (!coupon) return null;

  return creditCouponRewards(tenantId, coupon.id);
}

/* =========================================================
   EXPIRY
   ========================================================= */

/**
 * Flip overdue pending coupons to 'expired'. Cheap single UPDATE and
 * safe to call on every read path that shows the list.
 */
export async function expireStaleCoupons(tenantId) {
  if (!tenantId) return 0;

  await ensureSchema();

  const db = getDb();
  const nowIso = new Date().toISOString();

  const { rowCount } = await db.query(
    `
      UPDATE customer_coupons
      SET status = 'expired', "updatedAt" = $2
      WHERE "tenantId" = $1
        AND status = 'pending'
        AND "expiresAt" IS NOT NULL
        AND "expiresAt" <= $2
    `,
    [tenantId, nowIso],
  );

  return rowCount || 0;
}

/* =========================================================
   CLAWBACK
   ========================================================= */

/**
 * Reverse the redeemer customer's bonus because an order was cancelled.
 *
 * Called from the order cancel/refund hook. The rules live in
 * `evaluateClawback`; this only carries them out.
 *
 * Two design points worth not undoing:
 *
 * - The debit may take the balance negative (`allowNegative`). The bonus was
 *   spendable, so the customer may already have used it on something else by
 *   the time the order is cancelled. Refusing the debit would leave the bonus
 *   in the wallet, which is precisely the loss this exists to prevent. A
 *   negative balance needs no special handling downstream: normal debits keep
 *   their `walletBalance >= amount` guard, so wallet payment fails until the
 *   customer earns it back.
 *
 * - `redeemerClawbackedAt` is the idempotency key and is never cleared. The
 *   clawback also clears `redeemerCreditedAt`, so the row goes back to
 *   describing "no bonus in the wallet" and a later qualification can restore
 *   it through the same credit path as a fresh bind. The audit trail is the
 *   wallet ledger, which keeps all three movements.
 *
 * Returns { ok, reversed, amount, reason? } or { ok: false, error }.
 */
export async function clawbackRedeemerBonus({ tenantId, customerId, orderId = null }) {
  if (!tenantId || !customerId) {
    return { ok: false, error: "Missing customer" };
  }

  await ensureSchema();

  const db = getDb();
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `
        SELECT *
        FROM customer_coupons
        WHERE "tenantId" = $1
          AND "redeemerCustomerId" = $2
        LIMIT 1
        FOR UPDATE
      `,
      [tenantId, customerId],
    );

    const coupon = rows[0];

    const verdict = evaluateClawback({ coupon });

    if (!verdict.ok) {
      await client.query("ROLLBACK");

      return { ok: true, reversed: false, reason: verdict.reason };
    }

    /* Claim the reversal first. If two cancels race, only one gets a row
       back and only one debits.

       `redeemerCreditedAt` is cleared here as well as stamped, so the row
       goes back to describing "no bonus in the wallet" - which is what makes
       a later qualification restore it through the ordinary credit path.
       `redeemerClawbackedAt` is the half that is kept: it is never cleared,
       so this block cannot run twice. */
    const { rows: claimed } = await client.query(
      `
        UPDATE customer_coupons
        SET "redeemerCreditedAt" = NULL,
            "redeemerClawbackedAt" = $3,
            "redeemerApplied" = 0,
            "updatedAt" = $3
        WHERE id = $1
          AND "tenantId" = $2
          AND "redeemerClawbackedAt" IS NULL
          AND "redeemerCreditedAt" IS NOT NULL
        RETURNING id, "redeemerClawbackedAt"
      `,
      [coupon.id, tenantId, new Date().toISOString()],
    );

    if (!claimed[0]) {
      await client.query("ROLLBACK");

      return { ok: true, reversed: false, reason: "already_clawed_back" };
    }

    const debit = await applyWalletTransaction({
      tenantId,
      customerId,
      type: "debit",
      amount: verdict.amount,
      reason: REDEEMER_CLAWBACK_REASON,
      orderId,
      allowNegative: true,
      db: client,
    });

    if (!debit.ok) {
      /* Give the claim back so a retry can try again - a failed debit that
         kept the stamp would strand the reversal permanently, and one that
         left `redeemerCreditedAt` cleared would make the next attempt read
         the bonus as never having been paid. Both are restored from the
         row the FOR UPDATE above already loaded. */
      await client.query(
        `
          UPDATE customer_coupons
          SET "redeemerCreditedAt" = $3,
              "redeemerClawbackedAt" = NULL,
              "redeemerApplied" = $6,
              "updatedAt" = $4
          WHERE id = $1 AND "tenantId" = $2 AND "redeemerClawbackedAt" = $5
        `,
        [
          coupon.id,
          tenantId,
          coupon.redeemerCreditedAt,
          new Date().toISOString(),
          claimed[0].redeemerClawbackedAt,
          Number(coupon.redeemerApplied || 0),
        ],
      );

      await client.query("ROLLBACK");

      return { ok: false, error: debit.error || "Clawback failed" };
    }

    await client.query("COMMIT");

    return {
      ok: true,
      reversed: true,
      amount: verdict.amount,
      couponId: coupon.id,
      balance: debit.balance,
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});

    throw error;
  } finally {
    client.release();
  }
}

/* =========================================================
   READING
   ========================================================= */

/** Map a `customer_coupons` row to the API shape. */
export function mapCouponRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenantId,
    sharerCustomerId: row.sharerCustomerId || null,
    redeemerCustomerId: row.redeemerCustomerId || null,
    code: row.code || null,
    status: row.status,
    sharerRewardAmount: Number(row.sharerRewardAmount || 0),
    redeemerRewardAmount: Number(row.redeemerRewardAmount || 0),
    qualifyingOrderId: row.qualifyingOrderId || null,
    qualifyingOrderType: row.qualifyingOrderType || null,
    qualifyingOrderTotal:
      row.qualifyingOrderTotal === null || row.qualifyingOrderTotal === undefined
        ? null
        : Number(row.qualifyingOrderTotal),
    redeemedAt: row.redeemedAt || null,
    expiresAt: row.expiresAt || null,
    qualifiedAt: row.qualifiedAt || null,
    sharerCreditedAt: row.sharerCreditedAt || null,
    redeemerCreditedAt: row.redeemerCreditedAt || null,
    redeemerClawbackedAt: row.redeemerClawbackedAt || null,
    redeemerApplied: Number(row.redeemerApplied || 0),
    /* Whether the redeemer customer is currently holding the bonus. The clawback
       clears `redeemerCreditedAt`, so this is false after a reversal even
       though the credit happened - `status` cannot tell you either, since a
       clawed-back coupon is often still 'pending'. */
    redeemerBonusHeld: Boolean(row.redeemerCreditedAt),
    /* How much of that bonus is still unspent. Less than the reward once it
       has been drawn on an order, and zero once it is fully used. */
    redeemerBonusAvailable: availableRedeemerBonus({
      redeemerCreditedAt: row.redeemerCreditedAt,
      redeemerRewardAmount: row.redeemerRewardAmount,
      redeemerApplied: row.redeemerApplied,
    }),
    boundBy: row.boundBy || null,
    boundByUserId: row.boundByUserId || null,
    sharerName: row.sharerName ?? null,
    redeemerName: row.redeemerName ?? null,
    sharerPhone: row.sharerPhone ?? null,
    redeemerPhone: row.redeemerPhone ?? null,
    createdAt: row.createdAt || null,
    updatedAt: row.updatedAt || null,
  };
}

/** The columns both customer names need, joined once in one place. */
const COUPON_SELECT = `
  SELECT
    cr.*,
    rc.name AS "sharerName",
    rc.phone AS "sharerPhone",
    dc.name AS "redeemerName",
    dc.phone AS "redeemerPhone"
  FROM customer_coupons cr
  LEFT JOIN customers rc
    ON rc.id = cr."sharerCustomerId"
  LEFT JOIN customers dc
    ON dc.id = cr."redeemerCustomerId"
`;

/**
 * The business-side coupon list plus the counts that drive the stat
 * strip. Expired coupons are swept first so the numbers agree with the
 * rows underneath them.
 */
export async function listCoupons(tenantId, { status = null, search = "", limit = 100 } = {}) {
  await ensureSchema();

  await expireStaleCoupons(tenantId);

  const db = getDb();

  const params = [tenantId];
  const where = [`cr."tenantId" = $1`];

  const normalizedStatus = String(status || "").trim().toLowerCase();
  if (normalizedStatus && COUPON_STATUSES.includes(normalizedStatus)) {
    params.push(normalizedStatus);
    where.push(`cr.status = $${params.length}`);
  }

  const term = String(search || "").trim();
  if (term) {
    params.push(`%${term.toLowerCase()}%`);
    where.push(
      `(LOWER(COALESCE(rc.name, '')) LIKE $${params.length}
        OR LOWER(COALESCE(dc.name, '')) LIKE $${params.length}
        OR LOWER(COALESCE(rc.phone, '')) LIKE $${params.length}
        OR LOWER(COALESCE(dc.phone, '')) LIKE $${params.length}
        OR LOWER(COALESCE(cr.code, '')) LIKE $${params.length})`,
    );
  }

  params.push(Math.min(500, Math.max(1, Number(limit) || 100)));

  const { rows } = await db.query(
    `
      ${COUPON_SELECT}
      WHERE ${where.join(" AND ")}
      ORDER BY cr."createdAt" DESC
      LIMIT $${params.length}
    `,
    params,
  );

  const { rows: stats } = await db.query(
    `
      SELECT
        COUNT(*)::int AS "total",
        COUNT(*) FILTER (WHERE status = 'pending')::int AS "pending",
        COUNT(*) FILTER (WHERE status = 'qualified')::int AS "qualified",
        COUNT(*) FILTER (WHERE status = 'credited')::int AS "credited",
        COUNT(*) FILTER (WHERE status = 'expired')::int AS "expired",
        COUNT(*) FILTER (WHERE status = 'rejected')::int AS "rejected",
        COALESCE(SUM("sharerRewardAmount") FILTER (WHERE status = 'credited'), 0)
          AS "paidOut"
      FROM customer_coupons
      WHERE "tenantId" = $1
    `,
    [tenantId],
  );

  const summary = stats[0] || {};

  return {
    coupons: rows.map(mapCouponRow),
    stats: {
      total: Number(summary.total || 0),
      pending: Number(summary.pending || 0),
      qualified: Number(summary.qualified || 0),
      credited: Number(summary.credited || 0),
      expired: Number(summary.expired || 0),
      rejected: Number(summary.rejected || 0),
      paidOut: Number(summary.paidOut || 0),
    },
  };
}

/**
 * One coupon row, scoped to the tenant.
 */
export async function getCoupon(tenantId, couponId) {
  if (!tenantId || !couponId) return null;

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      ${COUPON_SELECT}
      WHERE cr.id = $1
        AND cr."tenantId" = $2
      LIMIT 1
    `,
    [couponId, tenantId],
  );

  return mapCouponRow(rows[0]);
}

/**
 * The coupon a specific customer was brought in by, or null.
 *
 * Used by the business customer dialog so a tenant can see whether the
 * customer already has a code applied before trying to enter one.
 */
export async function getCouponForRedeemerCustomer(tenantId, customerId) {
  if (!tenantId || !customerId) return null;

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      ${COUPON_SELECT}
      WHERE cr."tenantId" = $1
        AND cr."redeemerCustomerId" = $2
      LIMIT 1
    `,
    [tenantId, customerId],
  );

  return rows[0] ? mapCouponRow(rows[0]) : null;
}

/**
 * The signup bonus this customer is currently holding, or null.
 *
 * Checkout and booking call this to auto-apply the bonus to the payment. Two
 * things matter here:
 *
 * - `redeemerBonusHeld` is the gate, not `status`. The bonus is in the balance
 *   exactly while `redeemerCreditedAt` is set, so a reversal (which clears it)
 *   reads as null and a coupon that already qualified still reads as held.
 * - The amount is the bonus alone, never the wallet balance. A wallet holds
 *   earned bonus mixed with the customer's own topped-up cash, and this is
 *   spent without them touching a toggle - so it must not reach past the
 *   reward to the money they paid in.
 *
 * Returns `{ amount, couponId, earnedAt }`.
 */
export async function getHeldRedeemerBonus(tenantId, customerId) {
  const coupon = await getCouponForRedeemerCustomer(tenantId, customerId);

  if (!coupon?.redeemerBonusHeld) return null;

  /*
   * What is left of the bonus, not what it was worth. A bonus already spent
   * on a previous order leaves `redeemerCreditedAt` set, so reading the
   * original reward here would keep offering money that is no longer in the
   * wallet.
   */
  const amount = Number(coupon.redeemerBonusAvailable || 0);

  if (!(amount > 0)) return null;

  return {
    amount,
    rewardAmount: Number(coupon.redeemerRewardAmount || 0),
    couponId: coupon.id,
    earnedAt: coupon.redeemerCreditedAt,
  };
}

/**
 * Record that part of the coupon bonus was drawn on an order or booking.
 *
 * Called by checkout and booking immediately after the wallet debit, so the
 * bonus stops being offered once it has been used. Capped at the reward so a
 * double call can never push `redeemerApplied` past what was actually
 * granted, and a no-op once the clawback has cleared the credit.
 *
 * This is bookkeeping, not money movement - the wallet ledger is
 * authoritative for the balance. It is therefore deliberately not allowed to
 * throw: a failure here leaves the bonus looking slightly more available
 * than it is, which the balance clamp downstream still catches, whereas
 * failing the customer's order over a counter would not be acceptable.
 */
export async function applyRedeemerBonusToOrder({ tenantId, couponId, amount, db = null }) {
  if (!tenantId || !couponId) return false;

  const value = Number(amount || 0);

  if (!(value > 0)) return false;

  try {
    const exec = db || getDb();

    const { rows } = await exec.query(
      `
        UPDATE customer_coupons
        SET "redeemerApplied" = LEAST(
              "redeemerRewardAmount",
              "redeemerApplied" + $3
            ),
            "updatedAt" = $4
        WHERE id = $1
          AND "tenantId" = $2
          AND "redeemerCreditedAt" IS NOT NULL
        RETURNING "redeemerApplied"
      `,
      [couponId, tenantId, value, new Date().toISOString()],
    );

    return Boolean(rows[0]);
  } catch (error) {
    console.error("Coupon bonus accounting failed:", error?.message);

    return false;
  }
}

/**
 * The coupons a specific customer has brought in, newest first.
 *
 * The business customer dialog shows this next to the code they arrived with,
 * so a tenant can see the whole picture for one person: who sent them, and
 * who they sent.
 */
export async function listCouponsBySharer(tenantId, customerId, limit = 20) {
  if (!tenantId || !customerId) return [];

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      ${COUPON_SELECT}
      WHERE cr."tenantId" = $1
        AND cr."sharerCustomerId" = $2
      ORDER BY cr."createdAt" DESC
      LIMIT $3
    `,
    [tenantId, customerId, Number(limit) || 20],
  );

  return rows.map(mapCouponRow);
}

/**
 * Everything the storefront Coupons tab needs: the customer's own
 * code, the people they redeemer, and how much wallet credit those
 * coupons have actually paid them.
 *
 * Only ever called with a customer id that came out of
 * `requireCustomer`, so the tenantId in the JWT is authoritative here.
 */
export async function getCustomerCouponSummary(tenantId, customerId) {
  await ensureSchema();

  await expireStaleCoupons(tenantId);

  const db = getDb();

  /*
   * The storefront only reports the program as running when the tenant
   * has paid for the `coupons` feature - the config alone (which even
   * defaults to an active row) must not light the tab up for a store
   * that never bought it.
   */
  const modules = await getTenantEnabledModules(tenantId);

  const featureEnabled = modules.includes("coupons");

  const program = await getProgram(tenantId);
  const code = await getOrCreateCouponCode(tenantId, customerId);

  const { rows } = await db.query(
    `
      ${COUPON_SELECT}
      WHERE cr."tenantId" = $1
        AND cr."sharerCustomerId" = $2
      ORDER BY cr."createdAt" DESC
      LIMIT 200
    `,
    [tenantId, customerId],
  );

  const coupons = rows.map(mapCouponRow);

  /*
   * The other direction: coupons this customer was brought in by.
   *
   * The summary used to be outbound-only, which meant a customer who arrived
   * via someone else's code had their bonus land in the wallet with nothing
   * anywhere in the UI explaining it. Now that the bonus is credited
   * immediately they need to see it.
   *
   * A customer can be both - sharer and redeemer - so this is read
   * separately rather than derived from the outbound list.
   */
  const { rows: inboundRows } = await db.query(
    `
      ${COUPON_SELECT}
      WHERE cr."tenantId" = $1
        AND cr."redeemerCustomerId" = $2
      ORDER BY cr."createdAt" DESC
      LIMIT 5
    `,
    [tenantId, customerId],
  );

  const inbound = inboundRows.map(mapCouponRow)[0] || null;

  /* Only money that actually landed counts as earned. */
  const earned = coupons
    .filter((coupon) => coupon.sharerCreditedAt)
    .reduce((sum, coupon) => sum + coupon.sharerRewardAmount, 0);

  const pending = coupons.filter((coupon) => coupon.status === "pending").length;

  return {
    code: code.ok ? code.code : null,
    /* Zero rewards (or the feature not being purchased) mean the program
       is off for this tenant, so the storefront should hide the section. */
    isActive: Boolean(
      featureEnabled &&
        program?.isActive &&
        (program.sharerRewardAmount > 0 || program.redeemerRewardAmount > 0),
    ),
    program: program
      ? {
          sharerRewardAmount: program.sharerRewardAmount,
          redeemerRewardAmount: program.redeemerRewardAmount,
          minOrderValue: program.minOrderValue,
          attributionWindowDays: program.attributionWindowDays,
          qualifiesOn: program.qualifiesOn,
          /* Included to match mapProgramRow's shape. The storefront does not
             render it today, but omitting it here meant it read back as
             `undefined` - which any future copy about "after your first paid
             order" would then report as false. */
          requirePaid: program.requirePaid,
        }
      : null,
    coupons,
    /*
     * The coupon that brought THIS customer in, if any.
     *
     * Only a first name is exposed. The redeemer customer already knows who
     * sent them the code, so this confirms rather than reveals - and it keeps
     * the response from becoming a directory lookup by phone number.
     */
    sharedBy: inbound
      ? {
          id: inbound.id,
          firstName: (inbound.sharerName || "").trim().split(/\s+/)[0] || "A friend",
          redeemedAt: inbound.redeemedAt,
          status: inbound.status,
          rewardAmount: inbound.redeemerRewardAmount,
          /* Whether the bonus was credited and not clawed back. NOT the same as
             "still in the wallet" - spending it is an ordinary debit that leaves
             this stamp set. Use bonusAvailable for money the customer can
             actually spend today. */
          bonusHeld: inbound.redeemerBonusHeld,
          /* What is genuinely left to spend, which drops as it is used and is
             zero once it is gone or has been reversed. */
          bonusAvailable: Number(inbound.redeemerBonusAvailable || 0),
          bonusApplied: Number(inbound.redeemerApplied || 0),
          bonusCreditedAt: inbound.redeemerCreditedAt,
          bonusClawbackedAt: inbound.redeemerClawbackedAt,
          sharerRewardAmount: inbound.sharerRewardAmount,
          /* False once their own first order has qualified the coupon. */
          sharerCredited: Boolean(inbound.sharerCreditedAt),
        }
      : null,
    stats: {
      total: coupons.length,
      credited: coupons.filter((coupon) => coupon.status === "credited").length,
      pending,
      earned: Math.round(earned * 100) / 100,
    },
  };
}
