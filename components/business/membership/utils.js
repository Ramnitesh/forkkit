import { createId } from "@/lib/core/id";

export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/* Credit left across the active memberships, optionally for one plan. */
export const creditBalance = (memberships = [], planId) =>
  memberships
    .filter(
      (m) => m.status === "active" && (planId == null || String(m.planId) === String(planId)),
    )
    .reduce((total, m) => total + Number(m.remaining || 0), 0);

export function formatMembershipDate(value) {
  if (!value) return "-";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return "-";

  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function makeRequestKey() {
  return createId();
}
