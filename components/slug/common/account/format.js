import { normalizePhone } from "@/lib/core/phone";

export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/*
 * Translucent version of a foreground colour, for the small controls that sit
 * on a brand-filled card. Expressed as an 8-digit hex rather than a
 * `bg-current/20` utility, because `current` carries no alpha channel for
 * Tailwind to modify. `color` here is always the 6-digit hex that
 * getReadableColor returns, so appending alpha is safe.
 */
export const tintOver = (color, alpha) =>
  `${color}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0")}`;

export const formatDate = (value) => {
  if (!value) return "-";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return "-";

  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

/*
 * How a cohort member is identified in the shared list. The API only
 * sends a number for a member the counter enrolled without a name, so
 * the fallback is reached for those rows alone.
 */
export const memberLabel = (name, phone) => {
  if (name) return name;

  if (phone) return normalizePhone(phone);

  return "Member";
};
