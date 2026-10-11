/**
 * Customer Referral Rewards.
 *
 * A customer shares their personal code. When a brand-new customer signs
 * up with it — or a staff member enters it for them — a `customer_referrals`
 * row is created as 'pending' and the referred customer's bonus is credited
 * into their wallet straight away, so it can be spent on the very order that
 * earns the referrer their own reward. When that referred customer later
 * completes a paid, qualifying order or booking, the referrer is credited.
 *
 * The two sides settle at different moments on purpose: the referred customer's
 * bonus is the thing that makes the first order cheaper, so it has to exist
 * before that order is placed; the referrer's reward is the expensive side and
 * stays behind the "completed and paid" gate that stops a stream of throwaway
 * signups each collecting a payout.
 *
 * Bookings are `orders` rows with a booking mode, so orders and bookings
 * share one trigger — see `getRecordKind` in lib/record-access.js.
 *
 * Deliberate design notes:
 *
 * - Reward amounts are snapshotted onto the referral row at bind time.
 *   Reading them off the program at payout time would let a tenant lower
 *   the reward and retroactively change what earlier referrals earned.
 *
 * - Payout idempotency uses two nullable `*CreditedAt` columns rather
 *   than one status. Each side is claimed with its own conditional
 *   UPDATE; no row back means that side already paid. Two columns let a
 *   half-finished payout retry just the missing side instead of risking a
 *   double credit on the side that succeeded.
 *
 * - `referredCreditedAt` and `referredClawbackedAt` describe the referred
 *   bonus's CURRENT state, not its history: the credit stamp is set while the
 *   customer is holding the money and the clawback clears it, while the
 *   clawback stamp is never cleared and is what makes the reversal
 *   idempotent. That split is deliberate — a clawed-back referral has to look
 *   claimable again so a later qualification can restore it through the same
 *   credit path, without a separate restore function. The wallet ledger is
 *   where the history lives.
 *
 * - A single `status` cannot describe two independently-timed payouts. It
 *   tracks the referral's lifecycle for the referrer's benefit; the referred
 *   customer's own state is read from `referredCreditedAt`. Anything
 *   inferring the referred side from `status` alone is wrong — at bind time
 *   the bonus has already moved while status is still 'pending'.
 *
 * - The clawback may overdraw the wallet, and that is intended. The bonus is
 *   spendable, so by the time an order is cancelled the customer may have
 *   used it elsewhere and the tenant is still owed the reversal. It is the
 *   only caller that passes `allowNegative`, and a negative balance needs no
 *   special handling — ordinary debits keep their balance guard, so wallet
 *   payment fails until the customer earns it back.
 *
 * - `evaluateReferralForOrder` deliberately does NOT check whether the
 *   tenant currently has the feature enabled. A referral earned while the
 *   feature was active must still settle if the tenant lets it lapse and
 *   renews later, otherwise a subscription lapse silently confiscates
 *   rewards customers already qualified for. Feature gating stays on the
 *   config and UI paths.
 *
 * The decision functions live in lib/referral-rules.js and are re-exported
 * here, so scripts/check-referrals.mjs can test them without dragging in the
 * database and the wallet ledger.
 *
 * Not in scope (decided): email-match fraud checks, monthly payout caps, and
 * clawback when an order is cancelled *after* the referral already qualified
 * (the bonus is earned by then).
 */

import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "./mongodb.js";
import { applyWalletTransaction, getTenantEnabledModules } from "./wallet.js";

/*
 * The decision functions live in lib/referral-rules.js, which imports nothing.
 * They are re-exported here so callers have one import site for the whole
 * module, while scripts/check-referrals.mjs can load the rules on their own.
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
  REFERRED_BONUS_REASON,
  REFERRED_CLAWBACK_REASON,
  REFERRAL_WALLET_REASON,
  SETTLED_STATUSES,
  TERMINAL_STATUSES,
  availableReferredBonus,
  evaluateClawback,
  evaluateQualification,
  getRecordKind,
  isOrderPaid,
  isReferralExpired,
  normalizeAmount,
  normalizeCodeInput,
  normalizeQualifiesOn,
  normalizeWindowDays,
  phonesMatch,
  programAcceptsKind,
  randomCodeBody,
  shouldRestoreClawedBackBonus,
} from "./referral-rules.js";

/** The feature key that gates this module in the Features catalog. */
export const REFERRAL_FEATURE_KEY = "referrals";

/** Referral lifecycle. `qualified` means the order passed every check. */
export const REFERRAL_STATUSES = [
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
  REFERRED_BONUS_REASON,
  REFERRED_CLAWBACK_REASON,
  REFERRAL_WALLET_REASON,
  SETTLED_STATUSES,
  TERMINAL_STATUSES,
  availableReferredBonus,
  evaluateClawback,
  evaluateQualification,
  getRecordKind,
  isOrderPaid,
  isReferralExpired,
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

/** Map a `referral_programs` row to the API shape. */
function mapProgramRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenantId,
    isActive: Boolean(row.isActive),
    referrerRewardAmount: Number(row.referrerRewardAmount || 0),
    referredRewardAmount: Number(row.referredRewardAmount || 0),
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
      FROM referral_programs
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
        INSERT INTO referral_programs (
          id, "tenantId", "isActive",
          "referrerRewardAmount", "referredRewardAmount",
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
        DEFAULT_PROGRAM.referrerRewardAmount,
        DEFAULT_PROGRAM.referredRewardAmount,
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

  if (patch.referrerRewardAmount !== undefined) {
    push('"referrerRewardAmount"', normalizeAmount(patch.referrerRewardAmount));
  }

  if (patch.referredRewardAmount !== undefined) {
    push('"referredRewardAmount"', normalizeAmount(patch.referredRewardAmount));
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
      UPDATE referral_programs
      SET ${setParts.join(", ")}, "updatedAt" = ${updatedAtParam}
      WHERE "tenantId" = $${values.length}
    `,
    values,
  );

  return { ok: true, program: await getProgram(tenantId) };
}

/* =========================================================
   REFERRAL CODES
   ========================================================= */

/**
 * This customer's own code, minted on first request and cached on the
 * row. Retries on the unique (tenantId, referralCode) index, so a code
 * collision costs one extra INSERT attempt and never an error.
 *
 * Returns { ok, code } — ok=false means the customer could not be found
 * or is deactivated.
 */
export async function getOrCreateReferralCode(tenantId, customerId) {
  if (!tenantId || !customerId) return { ok: false, error: "Missing customer" };

  await ensureSchema();

  const db = getDb();

  const { rows: existing } = await db.query(
    `
      SELECT "referralCode"
      FROM customers
      WHERE id = $1
        AND "tenantId" = $2
        AND "isActive" = true
      LIMIT 1
    `,
    [customerId, tenantId],
  );

  if (!existing[0]) return { ok: false, error: "Customer not found" };

  if (existing[0].referralCode) {
    return { ok: true, code: existing[0].referralCode };
  }

  for (let attempt = 0; attempt < CODE_MAX_ATTEMPTS; attempt += 1) {
    const candidate = randomCodeBody();

    try {
      const { rows } = await db.query(
        `
          UPDATE customers
          SET "referralCode" = $3
          WHERE id = $1
            AND "tenantId" = $2
            AND "referralCode" IS NULL
          RETURNING "referralCode"
        `,
        [customerId, tenantId, candidate],
      );

      /* Another request won the race; use whatever it wrote. */
      if (rows[0]?.referralCode) return { ok: true, code: rows[0].referralCode };
    } catch (error) {
      /* 23505 = this candidate is already taken. Try another. */
      if (error?.code !== "23505") throw error;
    }
  }

  return { ok: false, error: "Could not generate a referral code" };
}

/**
 * Resolve a code a customer typed or arrived with into the referrer row.
 * Read-only, so the storefront can validate before committing to it.
 */
export async function resolveReferralCode(tenantId, code) {
  const normalized = normalizeCodeInput(code);
  if (!normalized) return { ok: false, error: "Enter a referral code" };

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT id, phone, name, "referralCode"
      FROM customers
      WHERE "tenantId" = $1
        AND "referralCode" = $2
        AND "isActive" = true
      LIMIT 1
    `,
    [tenantId, normalized],
  );

  const referrer = rows[0];
  if (!referrer) return { ok: false, error: "That referral code is not valid" };

  return {
    ok: true,
    referrer: {
      id: referrer.id,
      name: referrer.name || null,
      /* Only the first name, so a share link can say "invited by Riya"
         without leaking the full name or phone. */
      firstName: String(referrer.name || "").trim().split(/\s+/)[0] || null,
    },
  };
}

/* =========================================================
   BINDING A REFERRAL
   ========================================================= */

/**
 * Record that `referredCustomerId` arrived via `code`, and credit their
 * bonus straight away.
 *
 * This is the fraud gate and the only place a referral is created. The
 * code is resolved from the database here — the client only ever sends
 * the string, never a customer id, so nothing is trusted from the front
 * end. Both entry points (the customer's own OTP verify and the tenant
 * entering it on their behalf) call this, so there is exactly one set of
 * guards rather than two that can drift apart.
 *
 * Guards, in order:
 *   - the program must be active
 *   - the code must resolve to a referrer in this tenant
 *   - referrer and referred must not be the same person
 *   - same phone number is rejected
 *   - the referred customer must not already be attributed
 *
 * The immediate credit is claimed with the same conditional-UPDATE pattern
 * the payout uses, so a retry after a partial failure cannot double-credit.
 *
 * Returns { ok, referral, bonus } or { ok: false, error, code }.
 */
export async function bindReferral({
  tenantId,
  code,
  referredCustomerId,
  boundBy = BOUND_BY_CUSTOMER,
  boundByUserId = null,
}) {
  if (!tenantId || !referredCustomerId) {
    return { ok: false, error: "Missing customer", code: "missing_customer" };
  }

  await ensureSchema();

  const db = getDb();

  /*
   * The referral program config is only reachable through the feature-
   * gated business page, and the feature is what the store paid for — so
   * binding new referrals requires the `referrals` activation. Existing
   * earned rewards keep settling on later orders (evaluateReferralForOrder
   * deliberately does not re-check), which is the point of that exemption.
   */
  const modules = await getTenantEnabledModules(tenantId);

  if (!modules.includes("referrals")) {
    return {
      ok: false,
      error: "The referral program is not running",
      code: "program_off",
    };
  }

  const program = await getOrCreateProgram(tenantId);
  if (!program?.isActive) {
    return { ok: false, error: "The referral program is not running", code: "program_off" };
  }

  const resolved = await resolveReferralCode(tenantId, code);
  if (!resolved.ok) return { ok: false, error: resolved.error, code: "bad_code" };

  if (resolved.referrer.id === referredCustomerId) {
    return { ok: false, error: "You cannot refer yourself", code: "self_referral" };
  }

  const { rows: referredRows } = await db.query(
    `
      SELECT id, phone, name, "referralCode"
      FROM customers
      WHERE id = $1
        AND "tenantId" = $2
      LIMIT 1
    `,
    [referredCustomerId, tenantId],
  );

  const referred = referredRows[0];
  if (!referred) return { ok: false, error: "Customer not found", code: "missing_customer" };

  const { rows: referrerRows } = await db.query(
    `
      SELECT phone
      FROM customers
      WHERE id = $1
        AND "tenantId" = $2
      LIMIT 1
    `,
    [resolved.referrer.id, tenantId],
  );

  /* The same-phone guard is the one abuse vector we block. A second
     number on the same handset is still a different customer row, so
     this compares the numbers themselves, not the accounts. */
  if (phonesMatch(referrerRows[0]?.phone, referred.phone)) {
    return {
      ok: false,
      error: "You cannot use your own referral code",
      code: "same_phone",
    };
  }

  const { rows: existingRows } = await db.query(
    `
      SELECT id, status
      FROM customer_referrals
      WHERE "tenantId" = $1
        AND "referredCustomerId" = $2
      LIMIT 1
    `,
    [tenantId, referredCustomerId],
  );

  if (existingRows[0]) {
    return {
      ok: false,
      error: "This account already has a referral",
      code: "already_referred",
    };
  }

  const now = new Date();
  const nowIso = now.toISOString();

  /* The window is frozen here, not re-read at payout, so a tenant
     shortening the window cannot retroactively void live referrals. */
  const windowDays = normalizeWindowDays(program.attributionWindowDays);
  const expiresAt = windowDays
    ? new Date(now.getTime() + windowDays * 24 * 60 * 60 * 1000).toISOString()
    : null;

  const referral = {
    id: uuid(),
    tenantId,
    referrerCustomerId: resolved.referrer.id,
    referredCustomerId,
    code: normalizeCodeInput(code),
    status: "pending",
    referrerRewardAmount: program.referrerRewardAmount,
    referredRewardAmount: program.referredRewardAmount,
    referredAt: nowIso,
    expiresAt,
    createdAt: nowIso,
  };

  try {
    await db.query(
      `
        INSERT INTO customer_referrals (
          id, "tenantId", "referrerCustomerId", "referredCustomerId",
          code, status,
          "referrerRewardAmount", "referredRewardAmount",
          "referredAt", "expiresAt", "createdAt", "updatedAt",
          "boundBy", "boundByUserId"
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11,$12,$13)
      `,
      [
        referral.id,
        referral.tenantId,
        referral.referrerCustomerId,
        referral.referredCustomerId,
        referral.code,
        referral.status,
        referral.referrerRewardAmount,
        referral.referredRewardAmount,
        referral.referredAt,
        referral.expiresAt,
        referral.createdAt,
        boundBy,
        boundByUserId,
      ],
    );
  } catch (error) {
    /* 23505 = the unique (tenantId, referredCustomerId) index caught a
       concurrent signup. Treat it exactly like the pre-check miss. */
    if (error?.code !== "23505") throw error;
    return {
      ok: false,
      error: "This account already has a referral",
      code: "already_referred",
    };
  }

  /*
   * The referred customer's bonus, immediately.
   *
   * This is what makes the referral worth anything to them — it has to be in
   * the wallet before they place the order, because that is the order it is
   * meant to discount. Which means it is also the loss the clawback has to be
   * able to reverse, hence `clawbackReferredBonus` further down.
   *
   * Claimed conditionally on `referredCreditedAt IS NULL` rather than credited
   * straight after the INSERT: if this function is retried, the second run
   * claims nothing and does not pay twice.
   */
  const bonus = await creditReferredBonus({
    tenantId,
    referralId: referral.id,
    customerId: referredCustomerId,
    db,
  });

  return { ok: true, referral, bonus };
}

/**
 * Put the referred customer's bonus into their wallet, exactly once.
 *
 * Shared by bind time and by the restore-after-clawback path, so both write
 * the same ledger reason and both are guarded the same way.
 *
 * The claim keys on `referredCreditedAt IS NULL` alone. The clawback clears
 * that column, so a clawed-back referral becomes claimable again and this
 * same function restores it — no second write path to keep in step. It
 * cannot be reached twice for one bonus: bind calls it immediately after
 * inserting a brand-new row, and the restore path only runs for a referral
 * whose status is already 'qualified'.
 */
async function creditReferredBonus({ tenantId, referralId, customerId, db = null }) {
  const exec = db || getDb();

  /*
   * `referredApplied` resets here rather than in the clawback, so this one
   * statement covers both a fresh bind and a restoration: whichever path
   * makes the money available again also makes all of it available. Leaving
   * the old total behind would restore a bonus that reads as already spent.
   */
  const { rows: claimed } = await exec.query(
    `
      UPDATE customer_referrals
      SET "referredCreditedAt" = $3,
          "referredApplied" = 0,
          "updatedAt" = $3
      WHERE id = $1
        AND "tenantId" = $2
        AND "referredCreditedAt" IS NULL
      RETURNING "referredRewardAmount", "referredCreditedAt"
    `,
    [referralId, tenantId, new Date().toISOString()],
  );

  if (!claimed[0]) return { credited: false };

  const amount = Number(claimed[0].referredRewardAmount || 0);

  if (!(amount > 0)) return { credited: false };

  const credit = await applyWalletTransaction({
    tenantId,
    customerId,
    type: "credit",
    amount,
    reason: REFERRED_BONUS_REASON,
    db: exec,
  });

  if (!credit.ok) {
    /* Release the claim so a retry can try again, rather than leaving the
       bonus permanently unclaimable behind a stamped column. */
    await exec.query(
      `
        UPDATE customer_referrals
        SET "referredCreditedAt" = NULL, "updatedAt" = $3
        WHERE id = $1 AND "tenantId" = $2 AND "referredCreditedAt" = $4
      `,
      [referralId, tenantId, new Date().toISOString(), claimed[0].referredCreditedAt],
    );

    return { credited: false, error: credit.error };
  }

  return { credited: true, amount };
}

/* =========================================================
   QUALIFYING ON ORDER COMPLETION
   ========================================================= */

/**
 * Flip a pending referral to 'qualified' if this order satisfies the
 * program's rules, and snapshot which order did it.
 *
 * Returns the updated referral, or null when nothing applied. Null is the
 * normal case for the overwhelming majority of orders — this runs on every
 * completion — so it stays cheap and never throws for a business that
 * simply has no referral program.
 */
export async function evaluateReferralForOrder({ tenantId, orderId }) {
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

  /* Only touch referrals still waiting, so a re-completed order is a
     no-op rather than an error. */
  const { rows: referralRows } = await db.query(
    `
      SELECT *
      FROM customer_referrals
      WHERE "tenantId" = $1
        AND "referredCustomerId" = $2
        AND status = 'pending'
      LIMIT 1
    `,
    [tenantId, order.customerId],
  );

  const referral = referralRows[0];
  if (!referral) return null;

  const verdict = evaluateQualification({ program, referral, order });
  if (!verdict.ok) return null;

  const nowIso = new Date().toISOString();

  /* The status guard in the WHERE is the lock: two concurrent
     completions cannot both move the row out of 'pending'. */
  const { rows: updated } = await db.query(
    `
      UPDATE customer_referrals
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
    [referral.id, tenantId, order.id, verdict.kind, verdict.total, nowIso],
  );

  if (!updated[0]) return null;

  return mapReferralRow(updated[0]);
}

/**
 * Pay the referrer for a qualified referral.
 *
 * Only the referrer: the referred customer's bonus was already credited at
 * bind time (see `bindReferral`), because it has to exist before the order
 * they are about to place. This still handles that side defensively, so a
 * referral whose bonus was clawed back and then qualified gets it restored —
 * but it will not pay a second time for one that already landed.
 *
 * Each side is claimed with its own conditional UPDATE before the wallet
 * write. The claim lands first inside a transaction so a crash between
 * the two leaves the un-credited side claimable and the credited side
 * settled — never the other way round.
 */
export async function creditReferralRewards(tenantId, referralId) {
  if (!tenantId || !referralId) return null;

  await ensureSchema();

  const db = getDb();
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `
        SELECT *
        FROM customer_referrals
        WHERE id = $1
          AND "tenantId" = $2
        LIMIT 1
        FOR UPDATE
      `,
      [referralId, tenantId],
    );

    const referral = rows[0];
    if (!referral || referral.status !== "qualified") {
      await client.query("ROLLBACK");
      return null;
    }

    const nowIso = new Date().toISOString();
    const results = { referrer: false, referred: false };

    /* Referrer first — it is the promise the program makes. */
    if (!referral.referrerCreditedAt && referral.referrerCustomerId) {
      const amount = Number(referral.referrerRewardAmount || 0);

      if (amount > 0) {
        const { rows: claimed } = await client.query(
          `
            UPDATE customer_referrals
            SET "referrerCreditedAt" = $3, "updatedAt" = $3
            WHERE id = $1
              AND "tenantId" = $2
              AND "referrerCreditedAt" IS NULL
            RETURNING id
          `,
          [referralId, tenantId, nowIso],
        );

        if (claimed[0]) {
          const credit = await applyWalletTransaction({
            tenantId,
            customerId: referral.referrerCustomerId,
            type: "credit",
            amount,
            reason: REFERRAL_WALLET_REASON,
            orderId: referral.qualifyingOrderId || null,
            db: client,
          });

          if (!credit.ok) throw new Error(credit.error || "Referrer credit failed");
          results.referrer = true;
        }
      }
    }

    /*
     * The referred customer's bonus normally landed at bind time, so this is
     * only the restore path: it was credited, then clawed back when an order
     * was cancelled, and the customer has now gone on to qualify properly.
     * Without it they would lose the reward for a referral that worked.
     */
    if (
      shouldRestoreClawedBackBonus(referral) &&
      Number(referral.referredRewardAmount || 0) > 0
    ) {
      const restored = await creditReferredBonus({
        tenantId,
        referralId,
        customerId: referral.referredCustomerId,
        db: client,
      });

      results.referred = Boolean(restored.credited);
    }

    /* 'credited' once both claimable sides are done. A referral with a
       zero reward on one side still reaches 'credited' because that side
       had nothing to claim. */
    const { rows: finalRows } = await client.query(
      `
        SELECT * FROM customer_referrals WHERE id = $1 AND "tenantId" = $2
      `,
      [referralId, tenantId],
    );

    const final = finalRows[0];

    const referrerDone =
      Number(final.referrerRewardAmount || 0) <= 0 || Boolean(final.referrerCreditedAt);
    const referredDone =
      Number(final.referredRewardAmount || 0) <= 0 || Boolean(final.referredCreditedAt);

    if (referrerDone && referredDone) {
      await client.query(
        `
          UPDATE customer_referrals
          SET status = 'credited', "updatedAt" = $3
          WHERE id = $1 AND "tenantId" = $2 AND status = 'qualified'
        `,
        [referralId, tenantId, nowIso],
      );
    }

    await client.query("COMMIT");

    return {
      ok: true,
      referralId,
      credited: results,
      referrerAmount: Number(final.referrerRewardAmount || 0),
      referredAmount: Number(final.referredRewardAmount || 0),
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
 * Qualifies the referral, then pays it. Deliberately does not consult the
 * feature catalog: see the note at the top of this file about feature
 * expiry not confiscating earned rewards.
 */
export async function processReferralRewardForOrder(tenantId, orderId) {
  const referral = await evaluateReferralForOrder({ tenantId, orderId });
  if (!referral) return null;

  return creditReferralRewards(tenantId, referral.id);
}

/* =========================================================
   EXPIRY
   ========================================================= */

/**
 * Flip overdue pending referrals to 'expired'. Cheap single UPDATE and
 * safe to call on every read path that shows the list.
 */
export async function expireStaleReferrals(tenantId) {
  if (!tenantId) return 0;

  await ensureSchema();

  const db = getDb();
  const nowIso = new Date().toISOString();

  const { rowCount } = await db.query(
    `
      UPDATE customer_referrals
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
 * Reverse the referred customer's bonus because an order was cancelled.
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
 * - `referredClawbackedAt` is the idempotency key and is never cleared. The
 *   clawback also clears `referredCreditedAt`, so the row goes back to
 *   describing "no bonus in the wallet" and a later qualification can restore
 *   it through the same credit path as a fresh bind. The audit trail is the
 *   wallet ledger, which keeps all three movements.
 *
 * Returns { ok, reversed, amount, reason? } or { ok: false, error }.
 */
export async function clawbackReferredBonus({ tenantId, customerId, orderId = null }) {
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
        FROM customer_referrals
        WHERE "tenantId" = $1
          AND "referredCustomerId" = $2
        LIMIT 1
        FOR UPDATE
      `,
      [tenantId, customerId],
    );

    const referral = rows[0];

    const verdict = evaluateClawback({ referral });

    if (!verdict.ok) {
      await client.query("ROLLBACK");

      return { ok: true, reversed: false, reason: verdict.reason };
    }

    /* Claim the reversal first. If two cancels race, only one gets a row
       back and only one debits.

       `referredCreditedAt` is cleared here as well as stamped, so the row
       goes back to describing "no bonus in the wallet" — which is what makes
       a later qualification restore it through the ordinary credit path.
       `referredClawbackedAt` is the half that is kept: it is never cleared,
       so this block cannot run twice. */
    const { rows: claimed } = await client.query(
      `
        UPDATE customer_referrals
        SET "referredCreditedAt" = NULL,
            "referredClawbackedAt" = $3,
            "referredApplied" = 0,
            "updatedAt" = $3
        WHERE id = $1
          AND "tenantId" = $2
          AND "referredClawbackedAt" IS NULL
          AND "referredCreditedAt" IS NOT NULL
        RETURNING id, "referredClawbackedAt"
      `,
      [referral.id, tenantId, new Date().toISOString()],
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
      reason: REFERRED_CLAWBACK_REASON,
      orderId,
      allowNegative: true,
      db: client,
    });

    if (!debit.ok) {
      /* Give the claim back so a retry can try again — a failed debit that
         kept the stamp would strand the reversal permanently, and one that
         left `referredCreditedAt` cleared would make the next attempt read
         the bonus as never having been paid. Both are restored from the
         row the FOR UPDATE above already loaded. */
      await client.query(
        `
          UPDATE customer_referrals
          SET "referredCreditedAt" = $3,
              "referredClawbackedAt" = NULL,
              "referredApplied" = $6,
              "updatedAt" = $4
          WHERE id = $1 AND "tenantId" = $2 AND "referredClawbackedAt" = $5
        `,
        [
          referral.id,
          tenantId,
          referral.referredCreditedAt,
          new Date().toISOString(),
          claimed[0].referredClawbackedAt,
          Number(referral.referredApplied || 0),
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
      referralId: referral.id,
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

/** Map a `customer_referrals` row to the API shape. */
export function mapReferralRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenantId,
    referrerCustomerId: row.referrerCustomerId || null,
    referredCustomerId: row.referredCustomerId || null,
    code: row.code || null,
    status: row.status,
    referrerRewardAmount: Number(row.referrerRewardAmount || 0),
    referredRewardAmount: Number(row.referredRewardAmount || 0),
    qualifyingOrderId: row.qualifyingOrderId || null,
    qualifyingOrderType: row.qualifyingOrderType || null,
    qualifyingOrderTotal:
      row.qualifyingOrderTotal === null || row.qualifyingOrderTotal === undefined
        ? null
        : Number(row.qualifyingOrderTotal),
    referredAt: row.referredAt || null,
    expiresAt: row.expiresAt || null,
    qualifiedAt: row.qualifiedAt || null,
    referrerCreditedAt: row.referrerCreditedAt || null,
    referredCreditedAt: row.referredCreditedAt || null,
    referredClawbackedAt: row.referredClawbackedAt || null,
    referredApplied: Number(row.referredApplied || 0),
    /* Whether the referred customer is currently holding the bonus. The clawback
       clears `referredCreditedAt`, so this is false after a reversal even
       though the credit happened — `status` cannot tell you either, since a
       clawed-back referral is often still 'pending'. */
    referredBonusHeld: Boolean(row.referredCreditedAt),
    /* How much of that bonus is still unspent. Less than the reward once it
       has been drawn on an order, and zero once it is fully used. */
    referredBonusAvailable: availableReferredBonus({
      referredCreditedAt: row.referredCreditedAt,
      referredRewardAmount: row.referredRewardAmount,
      referredApplied: row.referredApplied,
    }),
    boundBy: row.boundBy || null,
    boundByUserId: row.boundByUserId || null,
    referrerName: row.referrerName ?? null,
    referredName: row.referredName ?? null,
    referrerPhone: row.referrerPhone ?? null,
    referredPhone: row.referredPhone ?? null,
    createdAt: row.createdAt || null,
    updatedAt: row.updatedAt || null,
  };
}

/** The columns both customer names need, joined once in one place. */
const REFERRAL_SELECT = `
  SELECT
    cr.*,
    rc.name AS "referrerName",
    rc.phone AS "referrerPhone",
    dc.name AS "referredName",
    dc.phone AS "referredPhone"
  FROM customer_referrals cr
  LEFT JOIN customers rc
    ON rc.id = cr."referrerCustomerId"
  LEFT JOIN customers dc
    ON dc.id = cr."referredCustomerId"
`;

/**
 * The business-side referral list plus the counts that drive the stat
 * strip. Expired referrals are swept first so the numbers agree with the
 * rows underneath them.
 */
export async function listReferrals(tenantId, { status = null, search = "", limit = 100 } = {}) {
  await ensureSchema();

  await expireStaleReferrals(tenantId);

  const db = getDb();

  const params = [tenantId];
  const where = [`cr."tenantId" = $1`];

  const normalizedStatus = String(status || "").trim().toLowerCase();
  if (normalizedStatus && REFERRAL_STATUSES.includes(normalizedStatus)) {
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
      ${REFERRAL_SELECT}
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
        COALESCE(SUM("referrerRewardAmount") FILTER (WHERE status = 'credited'), 0)
          AS "paidOut"
      FROM customer_referrals
      WHERE "tenantId" = $1
    `,
    [tenantId],
  );

  const summary = stats[0] || {};

  return {
    referrals: rows.map(mapReferralRow),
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
 * One referral row, scoped to the tenant.
 */
export async function getReferral(tenantId, referralId) {
  if (!tenantId || !referralId) return null;

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      ${REFERRAL_SELECT}
      WHERE cr.id = $1
        AND cr."tenantId" = $2
      LIMIT 1
    `,
    [referralId, tenantId],
  );

  return mapReferralRow(rows[0]);
}

/**
 * The referral a specific customer was brought in by, or null.
 *
 * Used by the business customer dialog so a tenant can see whether the
 * customer already has a code applied before trying to enter one.
 */
export async function getReferralForReferredCustomer(tenantId, customerId) {
  if (!tenantId || !customerId) return null;

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      ${REFERRAL_SELECT}
      WHERE cr."tenantId" = $1
        AND cr."referredCustomerId" = $2
      LIMIT 1
    `,
    [tenantId, customerId],
  );

  return rows[0] ? mapReferralRow(rows[0]) : null;
}

/**
 * The signup bonus this customer is currently holding, or null.
 *
 * Checkout and booking call this to auto-apply the bonus to the payment. Two
 * things matter here:
 *
 * - `referredBonusHeld` is the gate, not `status`. The bonus is in the balance
 *   exactly while `referredCreditedAt` is set, so a reversal (which clears it)
 *   reads as null and a referral that already qualified still reads as held.
 * - The amount is the bonus alone, never the wallet balance. A wallet holds
 *   earned bonus mixed with the customer's own topped-up cash, and this is
 *   spent without them touching a toggle — so it must not reach past the
 *   reward to the money they paid in.
 *
 * Returns `{ amount, referralId, earnedAt }`.
 */
export async function getHeldReferredBonus(tenantId, customerId) {
  const referral = await getReferralForReferredCustomer(tenantId, customerId);

  if (!referral?.referredBonusHeld) return null;

  /*
   * What is left of the bonus, not what it was worth. A bonus already spent
   * on a previous order leaves `referredCreditedAt` set, so reading the
   * original reward here would keep offering money that is no longer in the
   * wallet.
   */
  const amount = Number(referral.referredBonusAvailable || 0);

  if (!(amount > 0)) return null;

  return {
    amount,
    rewardAmount: Number(referral.referredRewardAmount || 0),
    referralId: referral.id,
    earnedAt: referral.referredCreditedAt,
  };
}

/**
 * Record that part of the referral bonus was drawn on an order or booking.
 *
 * Called by checkout and booking immediately after the wallet debit, so the
 * bonus stops being offered once it has been used. Capped at the reward so a
 * double call can never push `referredApplied` past what was actually
 * granted, and a no-op once the clawback has cleared the credit.
 *
 * This is bookkeeping, not money movement — the wallet ledger is
 * authoritative for the balance. It is therefore deliberately not allowed to
 * throw: a failure here leaves the bonus looking slightly more available
 * than it is, which the balance clamp downstream still catches, whereas
 * failing the customer's order over a counter would not be acceptable.
 */
export async function applyReferredBonusToOrder({ tenantId, referralId, amount, db = null }) {
  if (!tenantId || !referralId) return false;

  const value = Number(amount || 0);

  if (!(value > 0)) return false;

  try {
    const exec = db || getDb();

    const { rows } = await exec.query(
      `
        UPDATE customer_referrals
        SET "referredApplied" = LEAST(
              "referredRewardAmount",
              "referredApplied" + $3
            ),
            "updatedAt" = $4
        WHERE id = $1
          AND "tenantId" = $2
          AND "referredCreditedAt" IS NOT NULL
        RETURNING "referredApplied"
      `,
      [referralId, tenantId, value, new Date().toISOString()],
    );

    return Boolean(rows[0]);
  } catch (error) {
    console.error("Referral bonus accounting failed:", error?.message);

    return false;
  }
}

/**
 * The referrals a specific customer has brought in, newest first.
 *
 * The business customer dialog shows this next to the code they arrived with,
 * so a tenant can see the whole picture for one person: who sent them, and
 * who they sent.
 */
export async function listReferralsByReferrer(tenantId, customerId, limit = 20) {
  if (!tenantId || !customerId) return [];

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      ${REFERRAL_SELECT}
      WHERE cr."tenantId" = $1
        AND cr."referrerCustomerId" = $2
      ORDER BY cr."createdAt" DESC
      LIMIT $3
    `,
    [tenantId, customerId, Number(limit) || 20],
  );

  return rows.map(mapReferralRow);
}

/**
 * Everything the storefront Referrals tab needs: the customer's own
 * code, the people they referred, and how much wallet credit those
 * referrals have actually paid them.
 *
 * Only ever called with a customer id that came out of
 * `requireCustomer`, so the tenantId in the JWT is authoritative here.
 */
export async function getCustomerReferralSummary(tenantId, customerId) {
  await ensureSchema();

  await expireStaleReferrals(tenantId);

  const db = getDb();

  /*
   * The storefront only reports the program as running when the tenant
   * has paid for the `referrals` feature — the config alone (which even
   * defaults to an active row) must not light the tab up for a store
   * that never bought it.
   */
  const modules = await getTenantEnabledModules(tenantId);

  const featureEnabled = modules.includes("referrals");

  const program = await getProgram(tenantId);
  const code = await getOrCreateReferralCode(tenantId, customerId);

  const { rows } = await db.query(
    `
      ${REFERRAL_SELECT}
      WHERE cr."tenantId" = $1
        AND cr."referrerCustomerId" = $2
      ORDER BY cr."createdAt" DESC
      LIMIT 200
    `,
    [tenantId, customerId],
  );

  const referrals = rows.map(mapReferralRow);

  /*
   * The other direction: referrals this customer was brought in by.
   *
   * The summary used to be outbound-only, which meant a customer who arrived
   * via someone else's code had their bonus land in the wallet with nothing
   * anywhere in the UI explaining it. Now that the bonus is credited
   * immediately they need to see it.
   *
   * A customer can be both — referrer and referred — so this is read
   * separately rather than derived from the outbound list.
   */
  const { rows: inboundRows } = await db.query(
    `
      ${REFERRAL_SELECT}
      WHERE cr."tenantId" = $1
        AND cr."referredCustomerId" = $2
      ORDER BY cr."createdAt" DESC
      LIMIT 5
    `,
    [tenantId, customerId],
  );

  const inbound = inboundRows.map(mapReferralRow)[0] || null;

  /* Only money that actually landed counts as earned. */
  const earned = referrals
    .filter((referral) => referral.referrerCreditedAt)
    .reduce((sum, referral) => sum + referral.referrerRewardAmount, 0);

  const pending = referrals.filter((referral) => referral.status === "pending").length;

  return {
    code: code.ok ? code.code : null,
    /* Zero rewards (or the feature not being purchased) mean the program
       is off for this tenant, so the storefront should hide the section. */
    isActive: Boolean(
      featureEnabled &&
        program?.isActive &&
        (program.referrerRewardAmount > 0 || program.referredRewardAmount > 0),
    ),
    program: program
      ? {
          referrerRewardAmount: program.referrerRewardAmount,
          referredRewardAmount: program.referredRewardAmount,
          minOrderValue: program.minOrderValue,
          attributionWindowDays: program.attributionWindowDays,
          qualifiesOn: program.qualifiesOn,
          /* Included to match mapProgramRow's shape. The storefront does not
             render it today, but omitting it here meant it read back as
             `undefined` — which any future copy about "after your first paid
             order" would then report as false. */
          requirePaid: program.requirePaid,
        }
      : null,
    referrals,
    /*
     * The referral that brought THIS customer in, if any.
     *
     * Only a first name is exposed. The referred customer already knows who
     * sent them the code, so this confirms rather than reveals — and it keeps
     * the response from becoming a directory lookup by phone number.
     */
    referredBy: inbound
      ? {
          id: inbound.id,
          firstName: (inbound.referrerName || "").trim().split(/\s+/)[0] || "A friend",
          referredAt: inbound.referredAt,
          status: inbound.status,
          rewardAmount: inbound.referredRewardAmount,
          /* Whether the bonus was credited and not clawed back. NOT the same as
             "still in the wallet" — spending it is an ordinary debit that leaves
             this stamp set. Use bonusAvailable for money the customer can
             actually spend today. */
          bonusHeld: inbound.referredBonusHeld,
          /* What is genuinely left to spend, which drops as it is used and is
             zero once it is gone or has been reversed. */
          bonusAvailable: Number(inbound.referredBonusAvailable || 0),
          bonusApplied: Number(inbound.referredApplied || 0),
          bonusCreditedAt: inbound.referredCreditedAt,
          bonusClawbackedAt: inbound.referredClawbackedAt,
          referrerRewardAmount: inbound.referrerRewardAmount,
          /* False once their own first order has qualified the referral. */
          referrerCredited: Boolean(inbound.referrerCreditedAt),
        }
      : null,
    stats: {
      total: referrals.length,
      credited: referrals.filter((referral) => referral.status === "credited").length,
      pending,
      earned: Math.round(earned * 100) / 100,
    },
  };
}
