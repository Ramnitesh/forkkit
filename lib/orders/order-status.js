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
  /*
   * Delivery-only states. They sit between "ready" and the terminal money
   * states: a courier has the parcel, then it is handed over. `delivered`
   * is deliberately NOT terminal - the order still has to be completed to
   * issue its invoice and settle the money - but it is what the customer
   * sees, and it is what a return window counts from.
   */
  "in_transit",
  "delivered",
  "completed",
  "cancelled",
];

/**
 * Statuses that only make sense on delivery records. The edit screen only
 * offers them there, but the server enforces the same rule for a stale
 * client or a hand-crafted request.
 */
export const DELIVERY_ONLY_STATUSES = ["in_transit", "delivered"];

/** Display labels, in workflow order. Exported for the tenant-customizable
 * status config (lib/orders/order-status-config.js), which reuses these as the
 * fallback labels when a step has not been renamed. */
export const STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  preparing: "Preparing",
  ready: "Ready",
  in_transit: "In transit",
  delivered: "Delivered",
  completed: "Completed",
  cancelled: "Cancelled",
};

/**
 * Human label for a status. Falls back to the raw value (capitalised) so an
 * unknown status is still legible rather than blank.
 */
export function getOrderStatusLabel(value) {
  const normalized = String(value || "").trim().toLowerCase();

  if (!normalized) return "";

  if (STATUS_LABELS[normalized]) return STATUS_LABELS[normalized];

  /* Custom workflow keys and legacy underscores stay human-readable. */
  return String(normalized)
    .replace(/^custom_/, "")
    .split(/[_-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** Display labels for the status filter, in workflow order. */
export const ORDER_STATUS_OPTIONS = ALLOWED_STATUSES.map((value) => ({
  value,
  label: getOrderStatusLabel(value),
}));

/**
 * The workflow stages the Orders screen groups statuses into.
 *
 * Shared with the list API so the stage tabs and the server's `stage`
 * filter cannot disagree. The alias values (on_hold, processing, …) are
 * legacy spellings that older records may still carry; they are included
 * here so those rows land in the same tab the old client-side mapper put
 * them in.
 */
export const ORDER_STAGE_STATUSES = {
  stage1: ["pending", "on_hold", "hold", "paused", "awaiting", "review"],
  stage2: ["confirmed", "preparing", "processing", "in_progress", "assigned"],
  stage3: ["ready", "in_transit", "delivered", "out_for_delivery", "dispatched"],
  stage4: ["completed"],
  cancelled: ["cancelled"],
};

/** Every stage key, including the catch-all used for unknown statuses. */
export const ORDER_STAGE_KEYS = [...Object.keys(ORDER_STAGE_STATUSES), "orphan"];

const STAGE_BY_STATUS = Object.entries(ORDER_STAGE_STATUSES).reduce(
  (map, [stage, statuses]) => {
    for (const status of statuses) map[status] = stage;
    return map;
  },
  // Null-prototype so a stored status like "constructor" cannot resolve to
  // an Object method and leak a non-stage value into the tab counts.
  Object.create(null),
);

/** Map a stored status to the stage tab that owns it. */
export function getOrderStage(status) {
  const normalized = String(status || "")
    .trim()
    .toLowerCase();

  return STAGE_BY_STATUS[normalized] || "orphan";
}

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

/**
 * The two statuses that only a delivery record can hold. They describe a
 * courier carrying the parcel, which makes no sense for a dine-in bill or
 * a counter pickup; the PATCH route guards on this so a hand-crafted
 * request cannot put a non-delivery order "in transit".
 */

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
 * The single predicate behind "a settled record is read-only" - used by the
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
