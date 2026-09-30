/**
 * Canonical order status vocabulary.
 *
 * Previously triplicated: the business orders GET/POST route, the PATCH
 * route in orders/[id], and the status dropdown in app/business/orders/page.js.
 * Keeping one list means a status filter can never drift from the statuses the
 * detail view is able to set.
 */
export const ALLOWED_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "ready",
  "completed",
  "cancelled",
];

/** Display labels for the status filter, in workflow order. */
export const ORDER_STATUS_OPTIONS = ALLOWED_STATUSES.map((value) => ({
  value,
  label: value.charAt(0).toUpperCase() + value.slice(1),
}));

export const DEFAULT_ORDER_STATUS = "pending";

/** Normalizes arbitrary input to a valid status, or null when unrecognised. */
export function normalizeOrderStatus(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return ALLOWED_STATUSES.includes(normalized) ? normalized : null;
}

/**
 * Membership discounts can only be edited while an order is still live.
 * Terminal statuses lock the order's pricing.
 */
export function canEditMembership(order) {
  const status = String(order?.status || "").toLowerCase();
  return status !== "completed" && status !== "cancelled";
}
