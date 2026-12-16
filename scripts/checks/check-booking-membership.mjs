/**
 * Regression checks for the booking page's membership display rules.
 *
 * Run with: node scripts/checks/check-booking-membership.mjs
 *
 * Covers the two reported bugs:
 *   1. "Apply membership discount" disappearing for members.
 *   2. The membership opt-in staying ticked after the customer link was
 *      cleared or the phone number replaced.
 *
 * These mirror the server guards in lib/growth/membership.js - the storefront must
 * never promise a discount the server will refuse, nor hide one it will
 * happily grant.
 */

import {
  estimateMembershipDiscount,
  getMembershipBlocker,
  isCustomerLinked,
  maskPhone,
  normalizePhone,
} from "../../lib/bookings/booking-membership.js";

let failures = 0;

function check(name, condition, extra = "") {
  if (condition) {
    console.log(`  PASS  ${name}`);
  } else {
    failures += 1;

    console.log(`  FAIL  ${name} ${extra}`);
  }
}

const auth = (phone, name = "Ramjeet") => ({
  token: "jwt",
  customer: { id: "c1", phone, name },
});

const member = (over = {}) => ({
  id: "m1",
  planName: "Gold",
  discountPercent: 10,
  remaining: 5000,
  usesCount: 0,
  maxUses: 5,
  usesRemaining: 5,
  contributed: 5000,
  coveredProductIds: null,
  ...over,
});

const haircut = { id: "p1", name: "Haircut", price: 1000 };

console.log("\n1) Link is honoured only while the phone matches");
{
  check("matching phone", isCustomerLinked(auth("8888888881"), "8888888881"));
  check(
    "formatted phone still matches",
    isCustomerLinked(auth("8888888881"), " 88888-88881 "),
  );
  check("cleared phone drops link", !isCustomerLinked(auth("8888888881"), ""));
  check(
    "different phone drops link",
    !isCustomerLinked(auth("8888888881"), "9999999999"),
  );
  check("no link at all", !isCustomerLinked(null, "8888888881"));
  check(
    "linked phone must exist",
    !isCustomerLinked({ customer: {} }, "8888888881"),
  );
}

console.log("\n2) Bug 1 - the card no longer vanishes (blocker, not removal)");
{
  const m = member();

  check(
    "member + service → usable",
    getMembershipBlocker(m, 1000, haircut) === "",
  );

  /*
   * The restaurant/cafe case: no service selected, so no price. This is the
   * exact scenario that used to hide the whole payment summary.
   */
  check(
    "no service → explained, not hidden",
    getMembershipBlocker(m, 0, null) ===
      "Choose a service to use your membership",
    getMembershipBlocker(m, 0, null),
  );

  check(
    "drained balance → explained",
    getMembershipBlocker(member({ remaining: 0 }), 1000, haircut) ===
      "Your membership balance is fully used",
  );

  check(
    "visits used up → explained",
    getMembershipBlocker(member({ usesRemaining: 0 }), 1000, haircut) ===
      "You've used all the visits on your plan",
  );

  check(
    "unlimited visits (usesRemaining null) stays usable",
    getMembershipBlocker(member({ usesRemaining: null }), 1000, haircut) === "",
  );

  check(
    "out-of-scope service → explained",
    getMembershipBlocker(
      member({ coveredProductIds: ["facial"] }),
      1000,
      haircut,
    ) === "Haircut isn't covered by your plan",
    getMembershipBlocker(
      member({ coveredProductIds: ["facial"] }),
      1000,
      haircut,
    ),
  );

  check(
    "in-scope service stays usable",
    getMembershipBlocker(
      member({ coveredProductIds: ["p1"] }),
      1000,
      haircut,
    ) === "",
  );

  check(
    "non-member has no blocker",
    getMembershipBlocker(null, 1000, haircut) === "",
  );
}

console.log("\n3) Discount estimate stays capped by the balance");
{
  const m = member({ discountPercent: 10, remaining: 5000 });

  check(
    "10% of 1000",
    estimateMembershipDiscount(m, 1000, haircut, "") === 100,
  );

  check(
    "capped at remaining balance",
    estimateMembershipDiscount(
      member({ discountPercent: 50, remaining: 300 }),
      1000,
      haircut,
      "",
    ) === 300,
  );

  check(
    "blocked membership yields 0",
    estimateMembershipDiscount(m, 1000, haircut, "blocked") === 0,
  );

  check(
    "no service yields 0",
    estimateMembershipDiscount(
      m,
      0,
      null,
      "Choose a service to use your membership",
    ) === 0,
  );
}

console.log("\n4) Bug 2 - display state follows the link");
{
  /*
   * Mirrors the component's opt-in reset: any break in the link clears the
   * box, so it can never be submitted for a different customer.
   */
  function simulateState(useMembership, customerAuth, phone) {
    const linked = isCustomerLinked(customerAuth, phone);

    return linked ? useMembership : false;
  }

  check(
    "ticked box survives a matching phone",
    simulateState(true, auth("8888888881"), "8888888881") === true,
  );

  check(
    "clearing the phone clears the tick",
    simulateState(true, auth("8888888881"), "") === false,
  );

  check(
    "replacing the phone clears the tick",
    simulateState(true, auth("8888888881"), "7777777777") === false,
  );

  check(
    "retype to restore (still unticked)",
    simulateState(false, auth("8888888881"), "8888888881") === false,
  );
}

console.log("\n5) Phone helpers");
{
  check(
    "normalize emits E.164",
    normalizePhone("+91 88888-88881") === "+918888888881",
    normalizePhone("+91 88888-88881"),
  );
  check(
    "normalize supports international numbers",
    normalizePhone("+1 415 555 2671") === "+14155552671",
  );
  check("normalize of null", normalizePhone(null) === "");
  check(
    "mask keeps first/last two",
    maskPhone("8888888881") === "88••••••81",
    maskPhone("8888888881"),
  );
  check("mask rejects an invalid short number", maskPhone("1234") === "");
  check("mask of empty", maskPhone("") === "");
}

console.log(failures ? `\n${failures} FAILURE(S)` : "\nAll checks passed.");

process.exit(failures ? 1 : 0);
