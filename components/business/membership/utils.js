import { createId } from "@/lib/core/id";

export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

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
