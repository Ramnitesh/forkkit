/**
 * Pure-logic checks for the coupon reward rules in lib/growth/coupon-rules.js.
 *
 * No database and no server: everything asserted here is a decision function
 * that decides whether money moves, so it is the part worth pinning down
 * exactly. The live payout path (including the double-credit guard) is covered
 * by scripts/verify/verify-coupons.mjs.
 *
 * Imports lib/growth/coupon-rules.js rather than lib/growth/coupons.js on purpose - the
 * rules module has no imports at all, so it loads under plain node, whereas
 * lib/growth/coupons.js reaches the database through extensionless specifiers that
 * only webpack resolves.
 *
 * Usage: node --env-file=.env scripts/checks/check-coupons.mjs
 */

const {
  evaluateClawback,
  evaluateQualification,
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
  availableRedeemerBonus,
} = await import("../../lib/growth/coupon-rules.js");

let passed = 0;
let failed = 0;

function check(name, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`✅ PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`❌ FAIL  ${name}${detail ? ` - ${detail}` : ""}`);
  }
}

/* ---------------------------------------------------------------
   PROGRAM SETTING NORMALISATION

   These clamp hand-crafted API input, so a hostile or fat-fingered value
   must never be able to store a negative reward.
   --------------------------------------------------------------- */

check("normalizeAmount keeps a sane money value", normalizeAmount(150) === 150);
check(
  "normalizeAmount rounds to paise",
  normalizeAmount(10.005) === 10.01,
  String(normalizeAmount(10.005)),
);
check("normalizeAmount floors negatives to 0", normalizeAmount(-50) === 0);
check("normalizeAmount floors zero to 0", normalizeAmount(0) === 0);
check("normalizeAmount rejects NaN", normalizeAmount("abc") === 0);
check("normalizeAmount rejects Infinity", normalizeAmount(Infinity) === 0);
check("normalizeAmount rejects null", normalizeAmount(null) === 0);

check(
  "normalizeQualifiesOn accepts both",
  normalizeQualifiesOn("both") === "both",
);
check(
  "normalizeQualifiesOn lowercases",
  normalizeQualifiesOn("BOOKING") === "booking",
);
check(
  "normalizeQualifiesOn falls back on junk",
  normalizeQualifiesOn("nonsense") === "both",
);

check("normalizeWindowDays keeps 30", normalizeWindowDays(30) === 30);
check(
  "normalizeWindowDays floors 30.9 to 30",
  normalizeWindowDays(30.9) === 30,
);
check("normalizeWindowDays maps 0 to no limit", normalizeWindowDays(0) === 0);
check("normalizeWindowDays rejects negatives", normalizeWindowDays(-5) === 0);
check(
  "normalizeWindowDays caps at 10 years",
  normalizeWindowDays(99999) === 3650,
);

/* ---------------------------------------------------------------
   CODE HANDLING

   Codes get read aloud over the phone and typed from a chat message, so the
   alphabet must exclude glyphs that sound alike.
   --------------------------------------------------------------- */

check(
  "normalizeCodeInput uppercases and strips separators",
  normalizeCodeInput(" ab-cd 12 ") === "ABCD12",
);
check(
  "normalizeCodeInput caps length",
  normalizeCodeInput("A".repeat(64)).length === 32,
);
check("normalizeCodeInput of blank is blank", normalizeCodeInput("  ") === "");

const samples = Array.from({ length: 200 }, () => randomCodeBody());
const allCodesValid = samples.every((code) =>
  /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(code),
);
check(
  "randomCodeBody only emits unambiguous glyphs",
  allCodesValid,
  samples.find((c) => !/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(c)),
);
check(
  "randomCodeBody honours a custom length",
  randomCodeBody(10).length === 10,
);
check(
  "randomCodeBody is not constant",
  new Set(samples).size > samples.length * 0.9,
  `only ${new Set(samples).size} unique of ${samples.length}`,
);

/* ---------------------------------------------------------------
   SELF-COUPON / SAME-PHONE DETECTION
   --------------------------------------------------------------- */

check("identical phones match", phonesMatch("9876543210", "9876543210"));
check(
  "country prefix does not dodge the check",
  phonesMatch("+919876543210", "9876543210"),
);
check(
  "different country codes do not collide",
  !phonesMatch("+14155552671", "+441415552671"),
);
check(
  "leading zero does not dodge the check",
  phonesMatch("09876543210", "9876543210"),
);
check(
  "spaces do not dodge the check",
  phonesMatch("98765 43210", "9876543210"),
);
check(
  "different phones do not match",
  phonesMatch("9876543210", "9123456780") === false,
);
check("a blank phone never matches", phonesMatch("", "9876543210") === false);
check("two blanks never match", phonesMatch(null, undefined) === false);

/* ---------------------------------------------------------------
   EXPIRY
   --------------------------------------------------------------- */

const past = new Date(Date.now() - 86400000).toISOString();
const future = new Date(Date.now() + 86400000).toISOString();

check(
  "a coupon past its deadline is expired",
  isCouponExpired({ expiresAt: past }) === true,
);
check(
  "a coupon inside its window is not expired",
  isCouponExpired({ expiresAt: future }) === false,
);
check(
  "no deadline means never expired",
  isCouponExpired({ expiresAt: null }) === false,
);
check("no coupon means not expired", isCouponExpired(null) === false);
check(
  "unparseable deadline does not expire a coupon",
  isCouponExpired({ expiresAt: "not-a-date" }) === false,
);

/* ---------------------------------------------------------------
   PAYMENT DETECTION
   --------------------------------------------------------------- */

check(
  "paid marker counts as paid",
  isOrderPaid({ paymentStatus: "paid" }) === true,
);
check(
  "pending does not count as paid",
  isOrderPaid({ paymentStatus: "pending" }) === false,
);
check(
  "unpaid does not count as paid",
  isOrderPaid({ paymentStatus: "unpaid" }) === false,
);
check(
  "failed does not count as paid",
  isOrderPaid({ paymentStatus: "failed" }) === false,
);
check(
  "refunded does not count as paid",
  isOrderPaid({ paymentStatus: "refunded" }) === false,
);
check(
  "an explicit pending marker beats a positive amount",
  isOrderPaid({ paymentStatus: "pending", paymentAmount: 500 }) === false,
);
check(
  "no marker falls back to the amount received",
  isOrderPaid({ paymentStatus: null, paymentAmount: 500 }) === true,
);
check(
  "no marker and no amount is unpaid",
  isOrderPaid({ paymentStatus: null, paymentAmount: 0 }) === false,
);

/* ---------------------------------------------------------------
   ORDER KIND vs qualifiesOn
   --------------------------------------------------------------- */

check(
  "both accepts a delivery order",
  programAcceptsKind({ qualifiesOn: "both" }, { mode: "delivery" }) === true,
);
check(
  "both accepts a booking",
  programAcceptsKind({ qualifiesOn: "both" }, { mode: "booking" }) === true,
);
check(
  "order-only rejects a booking",
  programAcceptsKind({ qualifiesOn: "order" }, { mode: "booking" }) === false,
);
check(
  "order-only accepts a pickup",
  programAcceptsKind({ qualifiesOn: "order" }, { mode: "pickup" }) === true,
);
check(
  "booking-only rejects a delivery order",
  programAcceptsKind({ qualifiesOn: "booking" }, { mode: "delivery" }) ===
    false,
);
check(
  "booking-only accepts an appointment",
  programAcceptsKind({ qualifiesOn: "booking" }, { mode: "appointment" }) ===
    true,
);
check(
  "booking-only accepts a reservation",
  programAcceptsKind({ qualifiesOn: "booking" }, { mode: "reservation" }) ===
    true,
);
check(
  "a junk qualifiesOn falls back to both rather than blocking everything",
  programAcceptsKind({ qualifiesOn: "??? " }, { mode: "booking" }) === true,
);

/* ---------------------------------------------------------------
   THE FULL QUALIFICATION GATE

   Baseline that passes every rule, so each check below can break exactly one
   thing and prove that single rule is what stopped it.
   --------------------------------------------------------------- */

const PROGRAM = {
  isActive: true,
  sharerRewardAmount: 100,
  redeemerRewardAmount: 50,
  minOrderValue: 200,
  attributionWindowDays: 30,
  qualifiesOn: "both",
  requirePaid: true,
};

const COUPON = {
  id: "r1",
  status: "pending",
  redeemerCustomerId: "cust-b",
  sharerCustomerId: "cust-a",
  expiresAt: future,
};

const ORDER = {
  id: "o1",
  customerId: "cust-b",
  mode: "delivery",
  total: 350,
  paymentStatus: "paid",
  paymentAmount: 350,
};

const okVerdict = evaluateQualification({
  program: PROGRAM,
  coupon: COUPON,
  order: ORDER,
});
check(
  "a fully compliant order qualifies",
  okVerdict.ok === true,
  JSON.stringify(okVerdict),
);
check("the qualifying kind is reported as order", okVerdict.kind === "order");
check("the qualifying total is reported", okVerdict.total === 350);

check(
  "no coupon fails",
  evaluateQualification({ program: PROGRAM, coupon: null, order: ORDER })
    .reason === "no_coupon",
);
check(
  "no order fails",
  evaluateQualification({ program: PROGRAM, coupon: COUPON, order: null })
    .reason === "no_order",
);
check(
  "an already-credited coupon is not paid twice",
  evaluateQualification({
    program: PROGRAM,
    coupon: { ...COUPON, status: "credited" },
    order: ORDER,
  }).reason === "already_settled",
);
check(
  "an expired coupon cannot be revived by a qualifying order",
  evaluateQualification({
    program: PROGRAM,
    coupon: { ...COUPON, status: "expired" },
    order: ORDER,
  }).reason === "not_pending",
);
check(
  "a rejected coupon stays rejected",
  evaluateQualification({
    program: PROGRAM,
    coupon: { ...COUPON, status: "rejected" },
    order: ORDER,
  }).reason === "not_pending",
);
check(
  "a guest order (no customerId) earns nothing",
  evaluateQualification({
    program: PROGRAM,
    coupon: COUPON,
    order: { ...ORDER, customerId: null },
  }).reason === "guest_order",
);
check(
  "an order belonging to someone else earns nothing",
  evaluateQualification({
    program: PROGRAM,
    coupon: COUPON,
    order: { ...ORDER, customerId: "cust-z" },
  }).reason === "other_customer",
);
check(
  "a coupon past its window does not qualify",
  evaluateQualification({
    program: PROGRAM,
    coupon: { ...COUPON, expiresAt: past },
    order: ORDER,
  }).reason === "window_expired",
);
check(
  "a booking does not qualify under order-only",
  evaluateQualification({
    program: { ...PROGRAM, qualifiesOn: "order" },
    coupon: COUPON,
    order: { ...ORDER, mode: "booking" },
  }).reason === "kind_not_qualifying",
);
check(
  "a delivery order does not qualify under booking-only",
  evaluateQualification({
    program: { ...PROGRAM, qualifiesOn: "booking" },
    coupon: COUPON,
    order: ORDER,
  }).reason === "kind_not_qualifying",
);
check(
  "a booking DOES qualify under booking-only",
  evaluateQualification({
    program: { ...PROGRAM, qualifiesOn: "booking" },
    coupon: COUPON,
    order: { ...ORDER, mode: "booking" },
  }).ok === true,
);

/* The minimum-value boundary. Off-by-one here pays out money that should not
   have been paid, so both sides of the line are asserted. */
check(
  "an order one rupee below the minimum is rejected",
  evaluateQualification({
    program: PROGRAM,
    coupon: COUPON,
    order: { ...ORDER, total: 199 },
  }).reason === "below_minimum",
);
check(
  "an order exactly at the minimum qualifies",
  evaluateQualification({
    program: PROGRAM,
    coupon: COUPON,
    order: { ...ORDER, total: 200 },
  }).ok === true,
);
check(
  "a zero minimum accepts any positive order",
  evaluateQualification({
    program: { ...PROGRAM, minOrderValue: 0 },
    coupon: COUPON,
    order: { ...ORDER, total: 1 },
  }).ok === true,
);

check(
  "an unpaid order is rejected when payment is required",
  evaluateQualification({
    program: PROGRAM,
    coupon: COUPON,
    order: { ...ORDER, paymentStatus: "pending" },
  }).reason === "not_paid",
);
check(
  "an unpaid order is accepted when payment is not required",
  evaluateQualification({
    program: { ...PROGRAM, requirePaid: false },
    coupon: COUPON,
    order: { ...ORDER, paymentStatus: "pending" },
  }).ok === true,
);

/* ---------------------------------------------------------------
   ZERO-REWARD PROGRAMS

   A tenant who zeroes one side must not leave that coupon stuck in
   'qualified' forever, so the zero case has to fall through cleanly.
   --------------------------------------------------------------- */

check(
  "a zero sharer reward still lets the redeemer side be paid",
  evaluateQualification({
    program: { ...PROGRAM, sharerRewardAmount: 0 },
    coupon: COUPON,
    order: ORDER,
  }).ok === true,
);
check(
  "a zero redeemer reward still lets the sharer side be paid",
  evaluateQualification({
    program: { ...PROGRAM, redeemerRewardAmount: 0 },
    coupon: COUPON,
    order: ORDER,
  }).ok === true,
);

/* ---------------------------------------------------------------
   THE IMMEDIATE-BONUS CLAWBACK

   The redeemer customer's bonus is credited the moment a code binds, so
   these rules decide when it is taken back. The live debit and wallet
   effects are covered by scripts/verify/verify-coupon-immediate.mjs; this
   section pins the gate they call.
   --------------------------------------------------------------- */

const CREDITED = {
  redeemerRewardAmount: 71,
  redeemerCreditedAt: "2026-01-01T00:00:00.000Z",
  redeemerClawbackedAt: null,
  sharerCreditedAt: null,
  status: "pending",
  expiresAt: null,
};

check(
  "a live un-qualified bonus is reversed",
  evaluateClawback({ coupon: { ...CREDITED } }).ok === true,
  JSON.stringify(evaluateClawback({ coupon: { ...CREDITED } })),
);

check(
  "the reversal reports the amount to take",
  evaluateClawback({ coupon: { ...CREDITED } }).amount === 71,
);

check(
  "the clawback is idempotent",
  evaluateClawback({
    coupon: { ...CREDITED, redeemerClawbackedAt: "2026-01-02T00:00:00.000Z" },
  }).reason === "already_clawed_back",
);

check(
  "a bonus that was never credited has nothing to reverse",
  evaluateClawback({ coupon: { ...CREDITED, redeemerCreditedAt: null } })
    .reason === "never_credited",
);

check(
  "an earned coupon keeps its bonus",
  evaluateClawback({
    coupon: { ...CREDITED, sharerCreditedAt: "2026-01-03T00:00:00.000Z" },
  }).reason === "already_qualified",
);

check(
  "a qualified coupon with no sharer reward keeps its bonus",
  evaluateClawback({
    coupon: { ...CREDITED, qualifiedAt: "2026-01-03T00:00:00.000Z" },
  }).reason === "already_qualified",
);

check(
  "a zero-amount bonus is not reversed",
  evaluateClawback({ coupon: { ...CREDITED, redeemerRewardAmount: 0 } })
    .reason === "zero_amount",
);

check(
  "a missing coupon reverses nothing",
  evaluateClawback({ coupon: null }).reason === "no_coupon",
);

/*
 * An expired coupon still gave the bonus away, so the money still has to
 * come back. The status check runs before the expiry check precisely so an
 * expiry can never read as a reason to keep it.
 */
check(
  "an expired coupon's bonus is still reversed",
  evaluateClawback({
    coupon: {
      ...CREDITED,
      status: "expired",
      expiresAt: "2020-01-01T00:00:00.000Z",
    },
  }).ok === true,
);

check(
  "a coupon past its window but not yet swept is reversed too",
  evaluateClawback({
    coupon: { ...CREDITED, expiresAt: "2020-01-01T00:00:00.000Z" },
  }).ok === true,
);

/* --- Restoration after a clawback ---------------------------------

   A clawed-back row is credited-null + clawback-stamped: the reversal
   cleared the credit column and kept its own stamp forever. That pairing is
   the whole signal, which is why the fixture below does not simply add a
   clawback stamp to CREDITED - a row with both stamps is a bonus that was
   restored, not one that is waiting to be. */
const CLAWED_BACK = {
  ...CREDITED,
  redeemerCreditedAt: null,
  redeemerClawbackedAt: "2026-01-02T00:00:00.000Z",
};

check(
  "a clawed-back bonus is eligible for restoration",
  shouldRestoreClawedBackBonus({ ...CLAWED_BACK }) === true,
);

check(
  "an already-restored bonus is not restored twice",
  shouldRestoreClawedBackBonus({
    ...CLAWED_BACK,
    redeemerCreditedAt: "2026-01-03T00:00:00.000Z",
  }) === false,
);

check(
  "a bonus that was never clawed back needs no restoration",
  shouldRestoreClawedBackBonus({ ...CREDITED }) === false,
);

check(
  "a zero-amount clawed-back bonus is not restored",
  shouldRestoreClawedBackBonus({
    ...CLAWED_BACK,
    redeemerClawbackedAt: "2026-01-02T00:00:00.000Z",
    redeemerRewardAmount: 0,
  }) === false,
);

check(
  "no coupon means no restoration",
  shouldRestoreClawedBackBonus(null) === false,
);

/* ---------------------------------------------------------------
   WHAT IS LEFT OF THE BONUS

   `redeemerCreditedAt` says the bonus was credited and not clawed
   back. It does NOT say the money is still in the wallet, because
   spending it is an ordinary debit that never touches this row. These
   pin the arithmetic that keeps a spent bonus from being offered
   again - where it would take the customer's own topped-up cash.
   --------------------------------------------------------------- */

const HELD = {
  redeemerCreditedAt: "2026-01-01T00:00:00.000Z",
  redeemerClawbackedAt: null,
  redeemerRewardAmount: 200,
  redeemerApplied: 0,
};

check(
  "an untouched bonus is fully available",
  availableRedeemerBonus({ ...HELD }) === 200,
);

check(
  "a partly spent bonus reports only what is left",
  availableRedeemerBonus({ ...HELD, redeemerApplied: 50 }) === 150,
);

check(
  "a fully spent bonus has nothing left to offer",
  availableRedeemerBonus({ ...HELD, redeemerApplied: 200 }) === 0,
);

check(
  "over-application can never make the bonus negative",
  availableRedeemerBonus({ ...HELD, redeemerApplied: 500 }) === 0,
);

check(
  "a clawed-back bonus is not available even with no applied total",
  availableRedeemerBonus({
    ...HELD,
    redeemerCreditedAt: null,
    redeemerClawbackedAt: "2026-01-02T00:00:00.000Z",
  }) === 0,
);

/*
 * Deliberately no check here for "a restored bonus is fully available again".
 * This function only does the subtraction; making a restoration read as
 * untouched depends on creditRedeemerBonus resetting `redeemerApplied`, which
 * is a write this file cannot see. It is pinned live in
 * scripts/verify/verify-coupon-immediate.mjs.
 */

check(
  "a zero-amount reward offers nothing",
  availableRedeemerBonus({ ...HELD, redeemerRewardAmount: 0 }) === 0,
);

check(
  "a missing applied column reads as untouched, not as spent",
  availableRedeemerBonus({
    redeemerCreditedAt: "2026-01-01T00:00:00.000Z",
    redeemerRewardAmount: 200,
  }) === 200,
);

check(
  "a nonsense applied total does not produce a negative offer",
  availableRedeemerBonus({ ...HELD, redeemerApplied: Number.NaN }) === 200,
);

check("no coupon means no available bonus", availableRedeemerBonus(null) === 0);

console.log(`\n${passed} passed, ${failed} failed`);

process.exit(failed === 0 ? 0 : 1);
