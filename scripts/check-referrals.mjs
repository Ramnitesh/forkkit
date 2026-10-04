/**
 * Pure-logic checks for the referral reward rules in lib/referral-rules.js.
 *
 * No database and no server: everything asserted here is a decision function
 * that decides whether money moves, so it is the part worth pinning down
 * exactly. The live payout path (including the double-credit guard) is covered
 * by scripts/verify-referrals.mjs.
 *
 * Imports lib/referral-rules.js rather than lib/referrals.js on purpose — the
 * rules module has no imports at all, so it loads under plain node, whereas
 * lib/referrals.js reaches the database through extensionless specifiers that
 * only webpack resolves.
 *
 * Usage: node --env-file=.env scripts/check-referrals.mjs
 */

const {
  evaluateClawback,
  evaluateQualification,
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
  availableReferredBonus,
} = await import("../lib/referral-rules.js");

let passed = 0;
let failed = 0;

function check(name, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`✅ PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`❌ FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

/* ---------------------------------------------------------------
   PROGRAM SETTING NORMALISATION

   These clamp hand-crafted API input, so a hostile or fat-fingered value
   must never be able to store a negative reward.
   --------------------------------------------------------------- */

check("normalizeAmount keeps a sane money value", normalizeAmount(150) === 150);
check("normalizeAmount rounds to paise", normalizeAmount(10.005) === 10.01, String(normalizeAmount(10.005)));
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
check("normalizeWindowDays floors 30.9 to 30", normalizeWindowDays(30.9) === 30);
check("normalizeWindowDays maps 0 to no limit", normalizeWindowDays(0) === 0);
check("normalizeWindowDays rejects negatives", normalizeWindowDays(-5) === 0);
check("normalizeWindowDays caps at 10 years", normalizeWindowDays(99999) === 3650);

/* ---------------------------------------------------------------
   CODE HANDLING

   Codes get read aloud over the phone and typed from a chat message, so the
   alphabet must exclude glyphs that sound alike.
   --------------------------------------------------------------- */

check(
  "normalizeCodeInput uppercases and strips separators",
  normalizeCodeInput(" ab-cd 12 ") === "ABCD12",
);
check("normalizeCodeInput caps length", normalizeCodeInput("A".repeat(64)).length === 32);
check("normalizeCodeInput of blank is blank", normalizeCodeInput("  ") === "");

const samples = Array.from({ length: 200 }, () => randomCodeBody());
const allCodesValid = samples.every(
  (code) => /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(code),
);
check("randomCodeBody only emits unambiguous glyphs", allCodesValid, samples.find((c) => !/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(c)));
check("randomCodeBody honours a custom length", randomCodeBody(10).length === 10);
check(
  "randomCodeBody is not constant",
  new Set(samples).size > samples.length * 0.9,
  `only ${new Set(samples).size} unique of ${samples.length}`,
);

/* ---------------------------------------------------------------
   SELF-REFERRAL / SAME-PHONE DETECTION
   --------------------------------------------------------------- */

check("identical phones match", phonesMatch("9876543210", "9876543210"));
check("country prefix does not dodge the check", phonesMatch("+919876543210", "9876543210"));
check("leading zero does not dodge the check", phonesMatch("09876543210", "9876543210"));
check("spaces do not dodge the check", phonesMatch("98765 43210", "9876543210"));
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

check("a referral past its deadline is expired", isReferralExpired({ expiresAt: past }) === true);
check("a referral inside its window is not expired", isReferralExpired({ expiresAt: future }) === false);
check("no deadline means never expired", isReferralExpired({ expiresAt: null }) === false);
check("no referral means not expired", isReferralExpired(null) === false);
check(
  "unparseable deadline does not expire a referral",
  isReferralExpired({ expiresAt: "not-a-date" }) === false,
);

/* ---------------------------------------------------------------
   PAYMENT DETECTION
   --------------------------------------------------------------- */

check("paid marker counts as paid", isOrderPaid({ paymentStatus: "paid" }) === true);
check("pending does not count as paid", isOrderPaid({ paymentStatus: "pending" }) === false);
check("unpaid does not count as paid", isOrderPaid({ paymentStatus: "unpaid" }) === false);
check("failed does not count as paid", isOrderPaid({ paymentStatus: "failed" }) === false);
check("refunded does not count as paid", isOrderPaid({ paymentStatus: "refunded" }) === false);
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
  programAcceptsKind({ qualifiesOn: "booking" }, { mode: "delivery" }) === false,
);
check(
  "booking-only accepts an appointment",
  programAcceptsKind({ qualifiesOn: "booking" }, { mode: "appointment" }) === true,
);
check(
  "booking-only accepts a reservation",
  programAcceptsKind({ qualifiesOn: "booking" }, { mode: "reservation" }) === true,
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
  referrerRewardAmount: 100,
  referredRewardAmount: 50,
  minOrderValue: 200,
  attributionWindowDays: 30,
  qualifiesOn: "both",
  requirePaid: true,
};

const REFERRAL = {
  id: "r1",
  status: "pending",
  referredCustomerId: "cust-b",
  referrerCustomerId: "cust-a",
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

const okVerdict = evaluateQualification({ program: PROGRAM, referral: REFERRAL, order: ORDER });
check("a fully compliant order qualifies", okVerdict.ok === true, JSON.stringify(okVerdict));
check("the qualifying kind is reported as order", okVerdict.kind === "order");
check("the qualifying total is reported", okVerdict.total === 350);

check(
  "no referral fails",
  evaluateQualification({ program: PROGRAM, referral: null, order: ORDER }).reason === "no_referral",
);
check(
  "no order fails",
  evaluateQualification({ program: PROGRAM, referral: REFERRAL, order: null }).reason === "no_order",
);
check(
  "an already-credited referral is not paid twice",
  evaluateQualification({ program: PROGRAM, referral: { ...REFERRAL, status: "credited" }, order: ORDER }).reason ===
    "already_settled",
);
check(
  "an expired referral cannot be revived by a qualifying order",
  evaluateQualification({ program: PROGRAM, referral: { ...REFERRAL, status: "expired" }, order: ORDER }).reason ===
    "not_pending",
);
check(
  "a rejected referral stays rejected",
  evaluateQualification({ program: PROGRAM, referral: { ...REFERRAL, status: "rejected" }, order: ORDER }).reason ===
    "not_pending",
);
check(
  "a guest order (no customerId) earns nothing",
  evaluateQualification({ program: PROGRAM, referral: REFERRAL, order: { ...ORDER, customerId: null } }).reason ===
    "guest_order",
);
check(
  "an order belonging to someone else earns nothing",
  evaluateQualification({ program: PROGRAM, referral: REFERRAL, order: { ...ORDER, customerId: "cust-z" } }).reason ===
    "other_customer",
);
check(
  "a referral past its window does not qualify",
  evaluateQualification({ program: PROGRAM, referral: { ...REFERRAL, expiresAt: past }, order: ORDER }).reason ===
    "window_expired",
);
check(
  "a booking does not qualify under order-only",
  evaluateQualification({
    program: { ...PROGRAM, qualifiesOn: "order" },
    referral: REFERRAL,
    order: { ...ORDER, mode: "booking" },
  }).reason === "kind_not_qualifying",
);
check(
  "a delivery order does not qualify under booking-only",
  evaluateQualification({
    program: { ...PROGRAM, qualifiesOn: "booking" },
    referral: REFERRAL,
    order: ORDER,
  }).reason === "kind_not_qualifying",
);
check(
  "a booking DOES qualify under booking-only",
  evaluateQualification({
    program: { ...PROGRAM, qualifiesOn: "booking" },
    referral: REFERRAL,
    order: { ...ORDER, mode: "booking" },
  }).ok === true,
);

/* The minimum-value boundary. Off-by-one here pays out money that should not
   have been paid, so both sides of the line are asserted. */
check(
  "an order one rupee below the minimum is rejected",
  evaluateQualification({
    program: PROGRAM,
    referral: REFERRAL,
    order: { ...ORDER, total: 199 },
  }).reason === "below_minimum",
);
check(
  "an order exactly at the minimum qualifies",
  evaluateQualification({
    program: PROGRAM,
    referral: REFERRAL,
    order: { ...ORDER, total: 200 },
  }).ok === true,
);
check(
  "a zero minimum accepts any positive order",
  evaluateQualification({
    program: { ...PROGRAM, minOrderValue: 0 },
    referral: REFERRAL,
    order: { ...ORDER, total: 1 },
  }).ok === true,
);

check(
  "an unpaid order is rejected when payment is required",
  evaluateQualification({
    program: PROGRAM,
    referral: REFERRAL,
    order: { ...ORDER, paymentStatus: "pending" },
  }).reason === "not_paid",
);
check(
  "an unpaid order is accepted when payment is not required",
  evaluateQualification({
    program: { ...PROGRAM, requirePaid: false },
    referral: REFERRAL,
    order: { ...ORDER, paymentStatus: "pending" },
  }).ok === true,
);

/* ---------------------------------------------------------------
   ZERO-REWARD PROGRAMS

   A tenant who zeroes one side must not leave that referral stuck in
   'qualified' forever, so the zero case has to fall through cleanly.
   --------------------------------------------------------------- */

check(
  "a zero referrer reward still lets the referred side be paid",
  evaluateQualification({
    program: { ...PROGRAM, referrerRewardAmount: 0 },
    referral: REFERRAL,
    order: ORDER,
  }).ok === true,
);
check(
  "a zero referred reward still lets the referrer side be paid",
  evaluateQualification({
    program: { ...PROGRAM, referredRewardAmount: 0 },
    referral: REFERRAL,
    order: ORDER,
  }).ok === true,
);

/* ---------------------------------------------------------------
   THE IMMEDIATE-BONUS CLAWBACK

   The referred customer's bonus is credited the moment a code binds, so
   these rules decide when it is taken back. The live debit and wallet
   effects are covered by scripts/verify-referral-immediate.mjs; this
   section pins the gate they call.
   --------------------------------------------------------------- */

const CREDITED = {
  referredRewardAmount: 71,
  referredCreditedAt: "2026-01-01T00:00:00.000Z",
  referredClawbackedAt: null,
  referrerCreditedAt: null,
  status: "pending",
  expiresAt: null,
};

check(
  "a live un-qualified bonus is reversed",
  evaluateClawback({ referral: { ...CREDITED } }).ok === true,
  JSON.stringify(evaluateClawback({ referral: { ...CREDITED } })),
);

check(
  "the reversal reports the amount to take",
  evaluateClawback({ referral: { ...CREDITED } }).amount === 71,
);

check(
  "the clawback is idempotent",
  evaluateClawback({
    referral: { ...CREDITED, referredClawbackedAt: "2026-01-02T00:00:00.000Z" },
  }).reason === "already_clawed_back",
);

check(
  "a bonus that was never credited has nothing to reverse",
  evaluateClawback({ referral: { ...CREDITED, referredCreditedAt: null } }).reason ===
    "never_credited",
);

check(
  "an earned referral keeps its bonus",
  evaluateClawback({
    referral: { ...CREDITED, referrerCreditedAt: "2026-01-03T00:00:00.000Z" },
  }).reason === "already_qualified",
);

check(
  "a zero-amount bonus is not reversed",
  evaluateClawback({ referral: { ...CREDITED, referredRewardAmount: 0 } }).reason ===
    "zero_amount",
);

check(
  "a missing referral reverses nothing",
  evaluateClawback({ referral: null }).reason === "no_referral",
);

/*
 * An expired referral still gave the bonus away, so the money still has to
 * come back. The status check runs before the expiry check precisely so an
 * expiry can never read as a reason to keep it.
 */
check(
  "an expired referral's bonus is still reversed",
  evaluateClawback({
    referral: { ...CREDITED, status: "expired", expiresAt: "2020-01-01T00:00:00.000Z" },
  }).ok === true,
);

check(
  "a referral past its window but not yet swept is reversed too",
  evaluateClawback({
    referral: { ...CREDITED, expiresAt: "2020-01-01T00:00:00.000Z" },
  }).ok === true,
);

/* --- Restoration after a clawback ---------------------------------

   A clawed-back row is credited-null + clawback-stamped: the reversal
   cleared the credit column and kept its own stamp forever. That pairing is
   the whole signal, which is why the fixture below does not simply add a
   clawback stamp to CREDITED — a row with both stamps is a bonus that was
   restored, not one that is waiting to be. */
const CLAWED_BACK = {
  ...CREDITED,
  referredCreditedAt: null,
  referredClawbackedAt: "2026-01-02T00:00:00.000Z",
};

check(
  "a clawed-back bonus is eligible for restoration",
  shouldRestoreClawedBackBonus({ ...CLAWED_BACK }) === true,
);

check(
  "an already-restored bonus is not restored twice",
  shouldRestoreClawedBackBonus({
    ...CLAWED_BACK,
    referredCreditedAt: "2026-01-03T00:00:00.000Z",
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
    referredClawbackedAt: "2026-01-02T00:00:00.000Z",
    referredRewardAmount: 0,
  }) === false,
);

check("no referral means no restoration", shouldRestoreClawedBackBonus(null) === false);

/* ---------------------------------------------------------------
   WHAT IS LEFT OF THE BONUS

   `referredCreditedAt` says the bonus was credited and not clawed
   back. It does NOT say the money is still in the wallet, because
   spending it is an ordinary debit that never touches this row. These
   pin the arithmetic that keeps a spent bonus from being offered
   again — where it would take the customer's own topped-up cash.
   --------------------------------------------------------------- */

const HELD = {
  referredCreditedAt: "2026-01-01T00:00:00.000Z",
  referredClawbackedAt: null,
  referredRewardAmount: 200,
  referredApplied: 0,
};

check(
  "an untouched bonus is fully available",
  availableReferredBonus({ ...HELD }) === 200,
);

check(
  "a partly spent bonus reports only what is left",
  availableReferredBonus({ ...HELD, referredApplied: 50 }) === 150,
);

check(
  "a fully spent bonus has nothing left to offer",
  availableReferredBonus({ ...HELD, referredApplied: 200 }) === 0,
);

check(
  "over-application can never make the bonus negative",
  availableReferredBonus({ ...HELD, referredApplied: 500 }) === 0,
);

check(
  "a clawed-back bonus is not available even with no applied total",
  availableReferredBonus({
    ...HELD,
    referredCreditedAt: null,
    referredClawbackedAt: "2026-01-02T00:00:00.000Z",
  }) === 0,
);

/*
 * Deliberately no check here for "a restored bonus is fully available again".
 * This function only does the subtraction; making a restoration read as
 * untouched depends on creditReferredBonus resetting `referredApplied`, which
 * is a write this file cannot see. It is pinned live in
 * scripts/verify-referral-immediate.mjs.
 */

check(
  "a zero-amount reward offers nothing",
  availableReferredBonus({ ...HELD, referredRewardAmount: 0 }) === 0,
);

check(
  "a missing applied column reads as untouched, not as spent",
  availableReferredBonus({
    referredCreditedAt: "2026-01-01T00:00:00.000Z",
    referredRewardAmount: 200,
  }) === 200,
);

check(
  "a nonsense applied total does not produce a negative offer",
  availableReferredBonus({ ...HELD, referredApplied: Number.NaN }) === 200,
);

check("no referral means no available bonus", availableReferredBonus(null) === 0);

console.log(`\n${passed} passed, ${failed} failed`);

process.exit(failed === 0 ? 0 : 1);
