/*
 * Which of a customer's memberships a bill should use by default: one that can
 * pay, covering the most of this cart, then the one expiring soonest.
 *
 * Pure and client-safe.
 */
import { estimateDiscount, lineProductId } from "./membership-scope.js";

const lineAmount = (line) =>
  Number(line?.unitPrice ?? line?.price ?? 0) * Math.max(1, Math.floor(Number(line?.qty || 1)));

const expiry = (membership) => {
  const time = Date.parse(membership?.expiresAt || "");
  return Number.isNaN(time) ? Number.MAX_SAFE_INTEGER : time;
};

/* What this membership would take off the bill: its discount plus credit. */
export function membershipValue(membership, lines) {
  const { discount, reason } = estimateDiscount(lines, membership);

  if (reason) return { usable: false, value: 0, reason };

  const covered = Array.isArray(membership.coveredProductIds)
    ? new Set(membership.coveredProductIds.map(String))
    : null;

  const eligible = (lines || [])
    .filter((line) => !covered || covered.has(lineProductId(line)))
    .reduce((sum, line) => sum + lineAmount(line), 0);

  const credit = Math.max(0, Number(membership.remaining || 0));

  return { usable: true, value: discount + Math.min(Math.max(0, eligible - discount), credit), reason: "" };
}

/** Best first; the given order settles ties. */
export function rankMemberships(memberships, lines) {
  return (memberships || [])
    .map((membership) => ({ membership, ...membershipValue(membership, lines) }))
    .sort(
      (a, b) =>
        Number(b.usable) - Number(a.usable) ||
        b.value - a.value ||
        expiry(a.membership) - expiry(b.membership),
    );
}
