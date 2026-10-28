/*
 * Per-business-type order / booking / appointment status workflows.
 *
 * Every business type gets its own status vocabulary tuned to how it works,
 * and the owner can rename labels, hide unused steps and reorder the
 * workflow from Settings. Stored on `tenants.orderStatusSettings` (jsonb) -
 * the same pattern as lib/payment-settings.js and lib/storefront-settings.js -
 * and resolved through this module so every screen (list filters, the detail
 * dropdown, the POS stepper, badges and the storefront's customer account)
 * reads ONE effective config instead of re-deriving its own.
 *
 * Two separate workflows per tenant, keyed by KIND:
 *   - "orders":  pickup / delivery / dine-in records (orders in the engine).
 *   - "bookings": bookings, appointments AND reservations - a salon slot and
 *     a hotel room are the same record kind here, see lib/business-capabilities
 *     and getRecordCapabilities.
 *
 * IMPORTANT INVARIANT: the status KEYS are the canonical vocabulary in
 * lib/order-status.js (pending, confirmed, preparing, ready, in_transit,
 * delivered, completed, cancelled). They are what is stored on records,
 * filtered by, and keyed in every server route. This module only customizes
 * the PRESENTATION of that vocabulary - which steps the tenant's workflow
 * shows and what each is called - never the keys. A record may always carry
 * a status that is currently hidden (someone hid a step after records were
 * raised on it), so readers must keep rendering, and the server keeps
 * accepting, every canonical key. That is what makes the config safe to
 * change at any time without migration.
 *
 * Shape stored/normalized:
 *   {
 *     orders:   [ { key, label, enabled? } ... ],   # workflow order
 *     bookings: [ { key, label, enabled? } ... ],
 *     cancelled: { label }                          # optionally renamed
 *   }
 *
 *   - `enabled` defaults to true; hidden steps simply don't resolve as new
 *     choices (existing records are unaffected).
 *   - Absent/legacy values resolve to the template's default workflow.
 */

import {
  DELIVERY_ONLY_STATUSES,
  TERMINAL_STATUSES,
  STATUS_LABELS,
} from "@/lib/order-status";

/** Every customizable key, in canonical order (before cancellation). */
export const WORKFLOW_KEYS = [
  "pending",
  "confirmed",
  "preparing",
  "ready",
  "in_transit",
  "delivered",
];

/**
 * Per-template DEFAULT workflows. A template not listed here falls back to
 * the generic defaults at the bottom. Keys mirror the tenant templates
 * (lib/business-capabilities.js) - several arrive via aliases.
 */

const FOOD_ORDER_WORKFLOW = [
  "pending",
  "confirmed",
  "preparing",
  "ready",
  { key: "in_transit" },
  { key: "delivered" },
];

const RETAIL_ORDER_WORKFLOW = [
  { key: "pending", label: "Placed" },
  "confirmed",
  { key: "preparing", label: "Packing" },
  { key: "ready", label: "Ready for pickup" },
];

const SERVICE_BOOKING_WORKFLOW = [
  { key: "pending", label: "Requested" },
  "confirmed",
  { key: "preparing", label: "In service" },
];

const RESERVATION_BOOKING_WORKFLOW = [
  { key: "pending", label: "Requested" },
  "confirmed",
];

const DEFAULT_ORDER_WORKFLOWS = {
  restaurant: FOOD_ORDER_WORKFLOW,
  cafe: FOOD_ORDER_WORKFLOW,
  bakery: FOOD_ORDER_WORKFLOW,
  tiffin: FOOD_ORDER_WORKFLOW,
  cloud_kitchen: FOOD_ORDER_WORKFLOW,
  fresh_market: FOOD_ORDER_WORKFLOW,
  ice_cream: FOOD_ORDER_WORKFLOW,
  laundry: FOOD_ORDER_WORKFLOW,
  local_services: FOOD_ORDER_WORKFLOW,

  retail: RETAIL_ORDER_WORKFLOW,
  boutique: RETAIL_ORDER_WORKFLOW,
  florist: RETAIL_ORDER_WORKFLOW,
  florist_shop: RETAIL_ORDER_WORKFLOW,
  stationery: RETAIL_ORDER_WORKFLOW,

  /*
   * Hotels and guest houses sell rooms AND room service. The order workflow
   * is the food one (room service routes through orders).
   */
  hotel: FOOD_ORDER_WORKFLOW,
  guest_house: FOOD_ORDER_WORKFLOW,
};

const DEFAULT_BOOKING_WORKFLOWS = {
  salon: SERVICE_BOOKING_WORKFLOW,
  spa: SERVICE_BOOKING_WORKFLOW,
  gym: SERVICE_BOOKING_WORKFLOW,
  pet_grooming: SERVICE_BOOKING_WORKFLOW,

  restaurant: RESERVATION_BOOKING_WORKFLOW,
  cafe: RESERVATION_BOOKING_WORKFLOW,
  hotel: RESERVATION_BOOKING_WORKFLOW,
  guest_house: RESERVATION_BOOKING_WORKFLOW,
  coworking: RESERVATION_BOOKING_WORKFLOW,
};

/** Generic fallbacks for any template not listed above. */
const GENERIC_ORDER_WORKFLOW = [
  "pending",
  "confirmed",
  { key: "preparing", label: "In progress" },
  { key: "ready", label: "Ready" },
];

const GENERIC_BOOKING_WORKFLOW = [
  { key: "pending", label: "Requested" },
  "confirmed",
];

const KINDS = ["orders", "bookings"];

const MAX_LABEL = 40;

const canonicalLabel = (key) => STATUS_LABELS[key] || key;

/**
 * Build one normalized workflow row from either a plain key (array entry)
 * or an object. Unknown keys are dropped - the workflow can only present
 * canonical vocabulary.
 */
function normalizeRow(entry) {
  const raw =
    entry && typeof entry === "object" ? entry : { key: String(entry || "") };

  const key = String(raw.key || "").trim().toLowerCase();

  if (!WORKFLOW_KEYS.includes(key)) return null;

  const label = String(raw.label ?? "").trim().slice(0, MAX_LABEL);

  return {
    key,
    label: label || canonicalLabel(key),
    ...(raw.enabled === false ? { enabled: false } : {}),
  };
}

/** Normalize one workflow list: canonical keys only, deduped, in order. */
function normalizeWorkflow(value, fallback) {
  const rows = (Array.isArray(value) ? value : []).reduce((acc, entry) => {
    const row = normalizeRow(entry);

    if (!row || acc.some((existing) => existing.key === row.key)) return acc;

    acc.push(row);

    return acc;
  }, []);

  /* Falls back to the template default when nothing usable was stored. */
  if (rows.length || !fallback) return rows;

  return fallback.map((entry) => normalizeRow(entry));
}

/**
 * Clamp an arbitrary stored/requested value into the canonical shape.
 * Idempotent and safe against half-formed merges from any client version.
 */
export function normalizeOrderStatusSettings(value) {
  const raw =
    value && typeof value === "object" && !Array.isArray(value) ? value : {};

  const orders = normalizeWorkflow(raw.orders, null);
  const bookings = normalizeWorkflow(raw.bookings, null);

  const cancelled = String(raw.cancelled?.label ?? "")
    .trim()
    .slice(0, MAX_LABEL);

  return {
    orders,
    bookings,
    ...(cancelled ? { cancelled: { label: cancelled } } : {}),
  };
}

/**
 * Resolve the effective config for a tenant row: the template's default
 * workflow with any stored override merged over it.
 *
 * The merge is per-kind and whole-list: a stored workflow REPLACES the
 * template default rather than diffing rows onto it, because Settings
 * writes the resolved list back after editing. That keeps "hide a step"
 * and "reorder" round-tripping cleanly.
 */
export function resolveOrderStatusSettings(tenant) {
  const normalized = normalizeOrderStatusSettings(
    tenant?.orderStatusSettings,
  );

  const template = String(tenant?.template || "").toLowerCase();

  return {
    orders:
      normalized.orders.length > 0
        ? normalized.orders
        : normalizeWorkflow(
            DEFAULT_ORDER_WORKFLOWS[template],
            GENERIC_ORDER_WORKFLOW,
          ),
    bookings:
      normalized.bookings.length > 0
        ? normalized.bookings
        : normalizeWorkflow(
            DEFAULT_BOOKING_WORKFLOWS[template],
            GENERIC_BOOKING_WORKFLOW,
          ),
    cancelled: {
      label: normalized.cancelled?.label || canonicalLabel("cancelled"),
    },
  };
}

/** Whether a template has a distinct booking workflow worth showing. */
export function hasBookingWorkflow(template) {
  return Boolean(
    DEFAULT_BOOKING_WORKFLOWS[String(template || "").toLowerCase()],
  );
}

/** The KIND a record runs its status workflow in, from its mode. */
export function kindForMode(mode) {
  return ["booking", "appointment", "reservation"].includes(
    String(mode || "").trim().toLowerCase(),
  )
    ? "bookings"
    : "orders";
}

/** The enabled steps of a resolved workflow, in configured order. */
export function enabledSteps(resolved, kind) {
  const rows = resolved?.[kind];

  return Array.isArray(rows) ? rows.filter((row) => row.enabled !== false) : [];
}

/** Human label for one canonical key under a tenant's resolved config. */
export function getStatusLabel(resolved, kind, key) {
  const normalized = String(key || "").trim().toLowerCase();

  if (!normalized) return "";

  if (TERMINAL_STATUSES.includes(normalized)) {
    if (normalized === "cancelled") {
      return resolved?.cancelled?.label || STATUS_LABELS.cancelled;
    }

    return STATUS_LABELS[normalized];
  }

  const rows = resolved?.[kind];

  const row = Array.isArray(rows)
    ? rows.find((candidate) => candidate.key === normalized)
    : null;

  return row?.label || canonicalLabel(normalized);
}

/**
 * The status options a record may be set to, per kind.
 *
 * `deliveryAvailable` gates the delivery rail (in_transit / delivered): they
 * are canonical statuses a delivery record can carry, but a pickup workflow
 * is not offered them even if a stray stored row still names one.
 *
 * `completed` and `cancelled` are appended - terminal money states are not
 * workflow steps to reorder, but they remain the option list's tail so a
 * bill can always be closed. Pass `includeTerminal: false` to drop them
 * (the stepper builds its own visual steps and never lists `cancelled`).
 */
export function statusOptionsForKind(
  resolved,
  kind,
  deliveryAvailable,
  { includeTerminal = true } = {},
) {
  if (!resolved) return null;

  const rows = enabledSteps(resolved, kind)
    .filter(
      (row) => deliveryAvailable || !DELIVERY_ONLY_STATUSES.includes(row.key),
    )
    .map((row) => ({ value: row.key, label: row.label }));

  if (!includeTerminal) return rows;

  return [
    ...rows,
    { value: "completed", label: STATUS_LABELS.completed },
    {
      value: "cancelled",
      label: resolved.cancelled?.label || STATUS_LABELS.cancelled,
    },
  ];
}
