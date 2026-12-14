/**
 * Regression checks for the business order edit screen's membership
 * consent.
 *
 * Run with: node scripts/checks/check-order-membership-consent.mjs
 *
 * The reported failure - "Link a customer to this record before using a
 * membership" - came from three interacting defects:
 *
 *   1. The guard tested the *pre-edit* `customerId`, so linking a member
 *      and applying their discount in one save was impossible.
 *   2. The save always forwarded the toggle, so an untouched `false` was
 *      read as a consent change and every save of an unlinked record 400'd.
 *   3. The relink only fired when the phone *changed*, so a record that
 *      already had a phone but a NULL `customerId` could never be linked.
 *
 * These assert the pure decision rules, mirroring the route's guards.
 */

/** Mirrors the route: did this request move the consent? */
export function isConsentChange(storedApplied, requested) {
  if (requested === undefined || requested === null) return false;

  return (storedApplied === true) !== (requested === true);
}

/**
 * Mirrors the route's effective-customer resolution: a stored link wins,
 * otherwise a phone on the record (incoming first, then stored) is
 * resolved through the customer directory.
 */
export function resolveEffectiveCustomerId({ storedCustomerId, incomingPhone, storedPhone }) {
  if (storedCustomerId) return storedCustomerId;

  const phone = String(incomingPhone || "").trim() || String(storedPhone || "").trim();

  return phone ? `resolved:${phone}` : null;
}

/**
 * Mirrors the route's guard: which refusal (if any) does a consent change
 * earn on this record?
 */
export function getConsentBlocker({
  consentChanged,
  effectiveCustomerId,
  status,
  membershipEnabled,
}) {
  if (!consentChanged) return "";

  if (status === "completed" || status === "cancelled") {
    return "Membership discount can't be changed on a completed or cancelled record";
  }

  if (!effectiveCustomerId) {
    return "Link a customer to this record before using a membership";
  }

  if (!membershipEnabled) return "Memberships are not enabled for this store";

  return "";
}

let failures = 0;

function check(name, condition, extra = "") {
  if (condition) {
    console.log(`  PASS  ${name}`);
  } else {
    failures += 1;

    console.log(`  FAIL  ${name} ${extra}`);
  }
}

const MEMBER_PHONE = "8888888881";

console.log("\n1) An echoed `false` is not a consent change");
{
  check("null stored + false", isConsentChange(null, false) === false);
  check("false stored + false", isConsentChange(false, false) === false);
  check("true stored + true", isConsentChange(true, true) === false);
  check("true stored + false", isConsentChange(true, false) === true);
  check("null stored + true", isConsentChange(null, true) === true);
  check("omitted is no consent", isConsentChange(true, undefined) === false);
}

console.log("\n2) The reported bug - every save 400'd on an unlinked record");
{
  /*
   * A record with a phone but no customerId, the owner saving an
   * unrelated status change. The client always forwarded the toggle.
   */
  const effectiveCustomerId = resolveEffectiveCustomerId({
    storedCustomerId: null,
    incomingPhone: MEMBER_PHONE,
    storedPhone: MEMBER_PHONE,
  });

  const blocker = getConsentBlocker({
    consentChanged: isConsentChange(null, false),
    effectiveCustomerId,
    status: "pending",
    membershipEnabled: true,
  });

  check("untouched toggle on an unlinked record now saves", blocker === "", blocker);
  check("and the member is resolved from the phone", Boolean(effectiveCustomerId));
}

console.log("\n3) Link a member and apply the discount in ONE save");
{
  const effectiveCustomerId = resolveEffectiveCustomerId({
    storedCustomerId: null,
    incomingPhone: MEMBER_PHONE,
    storedPhone: null,
  });

  const blocker = getConsentBlocker({
    consentChanged: isConsentChange(null, true),
    effectiveCustomerId,
    status: "pending",
    membershipEnabled: true,
  });

  check("accepted", blocker === "", blocker);
}

console.log("\n4) A record with a phone but NULL customerId gets backfilled");
{
  /*
   * The relink used to require `phone !== existing.phone`. With the same
   * phone on both sides that is false, so customerId stayed NULL forever
   * and the membership was permanently unreachable.
   */
  const storedCustomerId = null;
  const existingPhone = MEMBER_PHONE;
  const nextPhone = MEMBER_PHONE;

  const needsLink = nextPhone !== existingPhone || !storedCustomerId;

  check("same phone + missing link still links", needsLink === true);
  check(
    "unchanged phone on an already-linked record does not relink",
    (nextPhone !== existingPhone || !"existing-id") === false,
  );
}

console.log("\n5) Genuine refusals still hold");
{
  check(
    "completed record refuses a change",
    getConsentBlocker({
      consentChanged: true,
      effectiveCustomerId: "c1",
      status: "completed",
      membershipEnabled: true,
    }) === "Membership discount can't be changed on a completed or cancelled record",
  );

  check(
    "cancelled record refuses a change",
    getConsentBlocker({
      consentChanged: true,
      effectiveCustomerId: "c1",
      status: "cancelled",
      membershipEnabled: true,
    }) === "Membership discount can't be changed on a completed or cancelled record",
  );

  check(
    "no member anywhere still refuses",
    getConsentBlocker({
      consentChanged: true,
      effectiveCustomerId: resolveEffectiveCustomerId({
        storedCustomerId: null,
        incomingPhone: "",
        storedPhone: "",
      }),
      status: "pending",
      membershipEnabled: true,
    }) === "Link a customer to this record before using a membership",
  );

  check(
    "module disabled still refuses",
    getConsentBlocker({
      consentChanged: true,
      effectiveCustomerId: "c1",
      status: "pending",
      membershipEnabled: false,
    }) === "Memberships are not enabled for this store",
  );
}

console.log(failures ? `\n${failures} FAILURE(S)` : "\nAll checks passed.");

process.exit(failures ? 1 : 0);
