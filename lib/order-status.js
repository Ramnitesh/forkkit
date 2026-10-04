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

/**
 * Statuses a record can never leave without an explicit reset.
 *
 * Both are terminal in the sense that matters: reaching one has issued an
 * invoice, deducted stock and settled money against the customer's wallet, so
 * nothing about the record can be edited afterwards. `cancelled` was already
 * treated this way for money (`recordCancelled` on the client) and for the
 * membership discount (`canEditMembership`); `completed` was not.
 */
export const TERMINAL_STATUSES = ["completed", "cancelled"];

/** Normalizes arbitrary input to a valid status, or null when unrecognised. */
export function normalizeOrderStatus(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return ALLOWED_STATUSES.includes(normalized) ? normalized : null;
}

/** True for `completed` and `cancelled`. Accepts a status or a whole record. */
export function isTerminalStatus(value) {
  const status = String(
    typeof value === "object" && value !== null ? value.status : value,
  )
    .trim()
    .toLowerCase();

  return TERMINAL_STATUSES.includes(status);
}

/**
 * Whether the record's own content may still be edited.
 *
 * The single predicate behind "a settled record is read-only" — used by the
 * client to grey out every control and by the PATCH route to refuse the same
 * writes, so the UI can never present an edit the server will reject.
 */
export function canEditRecord(order) {
  return !isTerminalStatus(order);
}

/**
 * Membership discounts can only be edited while an order is still live.
 * Terminal statuses lock the order's pricing.
 *
 * Kept as its own name because it is read in three places that each say
 * something slightly different about WHY, and collapsing them would lose the
 * membership-specific reasoning (spent credit, issued invoice) that does not
 * apply to every other field on the record.
 */
export function canEditMembership(order) {
  return canEditRecord(order);
}
