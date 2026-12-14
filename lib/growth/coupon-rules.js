import { normalizePhone } from "../core/phone.js";

/**
 * Client-safe coupon reward rules.
 *
 * Split out of lib/growth/coupons.js for the same reason lib/bookings/booking-membership.js
 * exists alongside lib/growth/membership.js: these are the functions that decide
 * whether real money moves, and they need to be importable and testable
 * outside Next. lib/growth/coupons.js reaches the database and the wallet ledger,
 * and its import chain (`./mongodb` without a file extension) does not
 * resolve under plain `node`, so a check script cannot load it directly.
 *
 * The shared phone parser is the only dependency; there is no database, env,
 * or wallet import, which keeps scripts/checks/check-coupons.mjs runnable standalone.
 */

/** Which order kinds a tenant is willing to pay out on. */
export const QUALIFIES_ON = ["order", "booking", "both"];

/** Defaults for a brand-new program row. */
export const DEFAULT_PROGRAM = {
  isActive: true,
  sharerRewardAmount: 100,
  redeemerRewardAmount: 50,
  minOrderValue: 0,
  attributionWindowDays: 30,
  qualifiesOn: "both",
  requirePaid: true,
};

/** Shown as the ledger reason on both wallet transactions. */
export const COUPON_WALLET_REASON = "Coupon reward";

/**
 * The immediate credit the redeemer customer receives at bind time, and the
 * reversal of it. Separate strings so a wallet statement shows the round trip
 * as two movements rather than one line silently changing its meaning.
 */
export const REDEEMER_BONUS_REASON = "Coupon bonus";
export const REDEEMER_CLAWBACK_REASON = "Coupon bonus reversed";

/** How a coupon was attributed. */
export const BOUND_BY_CUSTOMER = "customer";
export const BOUND_BY_STAFF = "staff";

/** Statuses whose reward has already been paid out. */
export const SETTLED_STATUSES = ["credited"];

/** Statuses from which no further transition is possible. */
export const TERMINAL_STATUSES = ["credited", "expired", "rejected"];

/**
 * Ambiguous glyphs are left out of generated codes on purpose: these get
 * read aloud over the phone and typed from a WhatsApp message, so 0/O and
 * 1/I/l have to be distinguishable by ear.
 */
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;
export const CODE_MAX_ATTEMPTS = 12;

/* =========================================================
   NORMALISATION
   ========================================================= */

/** Clamp a tenant-supplied number into a sane, non-negative money value. */
export function normalizeAmount(value) {
  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed <= 0) return 0;

  return Math.round(parsed * 100) / 100;
}

/** Coerce any input to one of QUALIFIES_ON. */
export function normalizeQualifiesOn(value) {
  const normalized = String(value || "")
    .trim()
    .toLowerCase();

  return QUALIFIES_ON.includes(normalized)
    ? normalized
    : DEFAULT_PROGRAM.qualifiesOn;
}

/** Coerce any input to a positive whole number of days, 0 meaning "no limit". */
export function normalizeWindowDays(value) {
  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed <= 0) return 0;

  return Math.min(3650, Math.floor(parsed));
}

/** Uppercase and strip everything that is not a code character. */
export function normalizeCodeInput(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 32);
}

/** Two phones match when the digits match, ignoring spacing and country prefixes. */
export function phonesMatch(a, b) {
  const left = normalizePhone(a);
  const right = normalizePhone(b);

  if (!left || !right) return false;

  return left === right;
}

/**
 * A random coupon code body. Exported so the generator can be unit tested
 * without touching the uniqueness retry loop in lib/growth/coupon-binding.js.
 */
export function randomCodeBody(length = CODE_LENGTH) {
  let out = "";

  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }

  return out;
}

/* =========================================================
   TIME AND PAYMENT
   ========================================================= */

/** Has this coupon passed its attribution deadline? */
export function isCouponExpired(coupon, now = new Date()) {
  if (!coupon?.expiresAt) return false;

  const deadline = new Date(coupon.expiresAt).getTime();

  if (!Number.isFinite(deadline)) return false;

  return now.getTime() > deadline;
}

/**
 * An order the wallet covered in full is never marked paid, since nothing is
 * left to collect. It counts when the wallet gave more than the whole referral
 * bonus: some of it was then real money, so a bonus cannot earn the referrer a
 * reward by itself. Membership credit drawn into `walletApplied` is left out.
 */
function isPaidFromWallet(order, coupon) {
  const status = String(order.paymentStatus || "").trim().toLowerCase();
  if (!["", "pending", "unpaid"].includes(status)) return false;

  const wallet = Number(order.walletApplied || 0) - Number(order.membershipWalletPaid || 0);
  const covered = Number(order.walletApplied || 0) + Number(order.discount || 0);

  return (
    covered >= Number(order.total || 0) - 0.005 &&
    wallet > Number(coupon.redeemerRewardAmount || 0) + 0.005
  );
}

/**
 * Is this order/booking actually settled?
 *
 * The orders page already treats "paid" as the settled state, so that is the
 * primary signal. A couple of other spellings are accepted because payment
 * flows in this app write slightly different words.
 */
export function isOrderPaid(order) {
  const status = String(order?.paymentStatus || "")
    .trim()
    .toLowerCase();

  if (["paid", "completed", "success", "settled"].includes(status)) return true;

  /* An explicit unpaid/failed marker always loses to a positive amount. */
  if (["pending", "unpaid", "failed", "refunded", "partial"].includes(status)) {
    return false;
  }

  /* No marker at all: fall back to whether any money came in. */
  return Number(order?.paymentAmount || 0) > 0;
}

/* =========================================================
   ORDER KIND
   ========================================================= */

/** Booking modes, mirroring lib/auth/record-access.js BOOKING_MODES. */
export const BOOKING_MODES = ["booking", "appointment", "reservation"];

/** Order modes. A record with none of these falls back to `scheduledAt`. */
export const ORDER_MODES = [
  "pickup",
  "delivery",
  "dine-in",
  "dinein",
  "takeaway",
];

/**
 * Classify a record as "order" or "booking".
 *
 * A local copy of lib/auth/record-access.js `getRecordKind` rather than an import,
 * because that module is fine to import but keeping this file dependency-free
 * is what lets the check script load it under plain node. The two must agree:
 * `mode` is authoritative, and a pickup/delivery/dine-in record stays an order
 * even when it carries a scheduledAt slot, because that slot is when the
 * customer collects it rather than an appointment.
 */
export function getRecordKind(record) {
  const mode = String(record?.mode || "")
    .trim()
    .toLowerCase();

  if (BOOKING_MODES.includes(mode)) return "booking";
  if (ORDER_MODES.includes(mode)) return "order";

  return record?.scheduledAt ? "booking" : "order";
}

/**
 * Does a tenant's `qualifiesOn` setting accept this order kind?
 *
 * Uses the same classifier the orders list uses, so a coupon can never
 * disagree with what the business sees on screen.
 */
export function programAcceptsKind(program, record) {
  const setting = normalizeQualifiesOn(program?.qualifiesOn);

  if (setting === "both") return true;

  return getRecordKind(record) === setting;
}

/* =========================================================
   THE QUALIFICATION GATE
   ========================================================= */

/**
 * Every rule that must hold before a coupon may be paid out.
 *
 * Returns { ok: true, kind, total } or { ok: false, reason }. `reason` is a
 * stable machine-ish code so callers can log it and tests can assert on it
 * without matching prose.
 */
export function evaluateQualification({ program, coupon, order }) {
  if (!coupon) return { ok: false, reason: "no_coupon" };

  if (SETTLED_STATUSES.includes(coupon.status)) {
    return { ok: false, reason: "already_settled" };
  }

  if (TERMINAL_STATUSES.includes(coupon.status)) {
    return { ok: false, reason: "not_pending" };
  }

  if (!order) return { ok: false, reason: "no_order" };

  if (!order.customerId) return { ok: false, reason: "guest_order" };

  /* The order must belong to the redeemer customer, not just any order. */
  if (order.customerId !== coupon.redeemerCustomerId) {
    return { ok: false, reason: "other_customer" };
  }

  if (isCouponExpired(coupon)) return { ok: false, reason: "window_expired" };

  if (!programAcceptsKind(program, order)) {
    return { ok: false, reason: "kind_not_qualifying" };
  }

  const kind = getRecordKind(order);
  const total = Number(order.total || 0);

  const minValue = Number(program?.minOrderValue || 0);

  if (Number.isFinite(minValue) && minValue > 0 && total < minValue) {
    return { ok: false, reason: "below_minimum", kind, total };
  }

  if (program?.requirePaid && !isOrderPaid(order) && !isPaidFromWallet(order, coupon)) {
    return { ok: false, reason: "not_paid", kind, total };
  }

  return { ok: true, kind, total };
}

/* =========================================================
   THE IMMEDIATE-BONUS CLAWBACK

   The redeemer customer is credited their bonus the moment a code binds, so
   it is already spendable on the very order that is meant to earn it. If that
   order is cancelled the bonus has to go back, or a fake signup is a free
   bonus with no qualifying order ever recorded.
   ========================================================= */

/**
 * Whether a cancelled order should reverse the redeemer customer's bonus.
 *
 * Deliberately keyed on the coupon still being un-QUALIFIED rather than on
 * the cancelled order being the qualifying one. The narrow rule leaves a free
   cycle open: place an order, cancel it before completing, and
 * `qualifyingOrderId` is never set, so there is nothing to compare against -
 * repeat per account, bonus kept. Keying on qualification closes that, and
 * still covers "the qualifying order itself was cancelled" because a
 * cancelled order never qualifies.
 *
 * Once the coupon has qualified, the bonus is earned and stays, even if a
 * later order is cancelled. A customer who redeemer someone, watched that
 * coupon pay out, and then had an unrelated cancelled order should not lose
 * money they already earned. Status and expiry therefore do not narrow the
 * verdict further - only qualification does.
 *
 * Returns { ok: true, amount } or { ok: false, reason }.
 */
export function evaluateClawback({ coupon }) {
  if (!coupon) return { ok: false, reason: "no_coupon" };

  /* Never clawed back - the reversal is already done. Idempotency. */
  if (coupon.redeemerClawbackedAt) {
    return { ok: false, reason: "already_clawed_back" };
  }

  /* Nothing was given, so nothing to take. Covers coupons created before
     the immediate credit existed, and programs with a zero redeemer reward. */
  if (!coupon.redeemerCreditedAt) {
    return { ok: false, reason: "never_credited" };
  }

  const amount = Number(coupon.redeemerRewardAmount || 0);

  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, reason: "zero_amount" };
  }

  /* The coupon qualified - the bonus is earned. `qualifiedAt` covers a program
     with no sharer reward, where `sharerCreditedAt` is never stamped. */
  if (coupon.qualifiedAt || coupon.sharerCreditedAt) {
    return { ok: false, reason: "already_qualified" };
  }

  /*
   * Nothing below narrows this any further. An expired or rejected coupon
   * still handed the bonus over, so the money still has to come back - the
   * only thing that keeps it is the coupon having qualified, checked above.
   * Status and expiry are read for the caller's logging, not for the verdict,
   * so neither can become a reason to keep a bonus that was already spent.
   */
  return { ok: true, amount };
}

/**
 * Whether a qualifying order should re-credit a previously clawed-back bonus.
 *
 * The customer can cancel order A (bonus reversed), then complete order B and
 * qualify properly. Without this they would lose the reward for a coupon
 * that did in the end work.
 *
 * The two stamps describe the bonus's CURRENT state rather than its history:
 * `redeemerCreditedAt` is set while the customer is holding the money, and the
 * clawback clears it. `redeemerClawbackedAt` is the opposite - it is the
 * never-cleared record that a reversal happened, and it is what makes the
 * clawback idempotent. That split is what makes this predicate work at all:
 * a clawed-back coupon has both stamps in its history but only the
 * clawback one left on the row.
 *
 * The audit trail is the wallet ledger, which records the credit, the
 * reversal and the restoration as three separate movements.
 */
export function shouldRestoreClawedBackBonus(coupon) {
  if (!coupon) return false;

  if (!coupon.redeemerClawbackedAt) return false;

  /* Already sitting in their wallet again. */
  if (coupon.redeemerCreditedAt) return false;

  const amount = Number(coupon.redeemerRewardAmount || 0);

  return Number.isFinite(amount) && amount > 0;
}

/**
 * How much of the redeemer customer's bonus is still available to spend.
 *
 * Spending the bonus is an ordinary wallet debit and leaves the coupon row
 * untouched, so `redeemerCreditedAt` alone would keep offering a bonus that
 * is no longer in the wallet - and the balance clamp would then quietly take
 * the customer's own topped-up cash while reporting it as the reward. The
 * running `redeemerApplied` total is what makes "still in the wallet"
 * answerable.
 *
 * Zero once the clawback has cleared `redeemerCreditedAt`, so a restored
 * bonus becomes fully available again rather than resuming mid-way.
 */
export function availableRedeemerBonus(coupon) {
  if (!coupon) return 0;

  if (!coupon.redeemerCreditedAt) return 0;

  const reward = Number(coupon.redeemerRewardAmount || 0);
  const applied = Number(coupon.redeemerApplied || 0);

  if (!Number.isFinite(reward) || reward <= 0) return 0;

  const safeApplied = Number.isFinite(applied) && applied > 0 ? applied : 0;

  return Math.max(0, reward - safeApplied);
}
