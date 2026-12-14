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
 * share one trigger - see `getRecordKind` in lib/auth/record-access.js.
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
 * The decision functions live in lib/growth/coupon-rules.js and are re-exported
 * here, so scripts/checks/check-coupons.mjs can test them without dragging in the
 * database and the wallet ledger.
 *
 * Not in scope (decided): email-match fraud checks, monthly payout caps, and
 * clawback when an order is cancelled *after* the coupon already qualified
 * (the bonus is earned by then).
 */

export { COUPON_FEATURE_KEY, getProgram, getOrCreateProgram, saveProgram } from "./coupon-program.js";
export { getOrCreateCouponCode, resolveCouponCode, bindCoupon } from "./coupon-binding.js";
export {
  evaluateCouponForOrder,
  creditCouponRewards,
  processCouponRewardForOrder,
  clawbackRedeemerBonus,
  applyRedeemerBonusToOrder,
} from "./coupon-rewards.js";
export {
  COUPON_STATUSES,
  mapCouponRow,
  expireStaleCoupons,
  listCoupons,
  getCoupon,
  getCouponForRedeemerCustomer,
  getHeldRedeemerBonus,
  listCouponsBySharer,
  getCustomerCouponSummary,
} from "./coupon-queries.js";

/* The decision rules (lib/growth/coupon-rules.js imports nothing), so callers have one
   import site for the whole module. */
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
} from "./coupon-rules.js";
