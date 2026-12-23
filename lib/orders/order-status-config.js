/*
 * Per-business-type order / booking / appointment status workflows.
 *
 * Every business type gets its own status vocabulary tuned to how it works,
 * and the owner can rename labels, hide unused steps and reorder the
 * workflow from Settings. Stored on `tenants.orderStatusSettings` (jsonb) -
 * the same pattern as lib/payments/payment-settings.js and lib/storefront/storefront-settings.js -
 * and resolved through this module so every screen (list filters, the detail
 * dropdown, the POS stepper, badges and the storefront's customer account)
 * reads ONE effective config instead of re-deriving its own.
 *
 * Two separate workflows per tenant, keyed by KIND:
 *   - "orders":  pickup / delivery / dine-in records (orders in the engine).
 *   - "bookings": bookings, appointments AND reservations - a salon slot and
 *     a hotel room are the same record kind here, see lib/business/business-capabilities
 *     and getRecordCapabilities.
 *
 * IMPORTANT INVARIANT: every workflow key is either a canonical key from
 * lib/orders/order-status.js (pending, confirmed, preparing, ready, in_transit,
 * delivered, completed, cancelled) or a tenant-defined `custom_*` key added
 * in Settings. Both are valid stored record statuses. This module resolves
 * which steps the tenant shows, their labels and their order; it never
 * silently rewrites a stored key. A record may always carry a status that is
 * currently hidden (someone hid a step after records were raised), so readers
 * keep rendering it and the server keeps accepting it. That is what makes the
 * config safe to change at any time without migration.
 *
 * Shape stored/normalized:
 *   {
 *     orders:   [ { key, label, enabled?, custom? } ... ],   # workflow order
 *     bookings: [ { key, label, enabled?, custom? } ... ],
 *     cancelled: { label }                                  # optionally renamed
 *   }
 *
 *   - `enabled` defaults to true; hidden steps simply don't resolve as new
 *     choices (existing records are unaffected).
 *   - `custom: true` marks an owner-added step so Settings can remove it.
 *   - Absent/legacy values resolve to the template's default workflow.
 */

import { TERMINAL_STATUSES, STATUS_LABELS } from "@/lib/orders/order-status";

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
 * (lib/business/business-capabilities.js) - several arrive via aliases.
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
  clinic: SERVICE_BOOKING_WORKFLOW,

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

/*
 * Owner-added steps live in the same workflow arrays as the canonical keys.
 * A fixed prefix keeps them out of the legacy alias table and makes them
 * obvious in stored settings and audit payloads.
 */
export const CUSTOM_STATUS_PREFIX = "custom_";
const CUSTOM_KEY_PATTERN = /^custom_[a-z0-9]+(?:_[a-z0-9]+)*$/;

const isCustomKey = (key) => CUSTOM_KEY_PATTERN.test(String(key || ""));

const canonicalLabel = (key) => {
  const normalized = String(key || "")
    .trim()
    .toLowerCase();

  if (!normalized) return "";

  if (STATUS_LABELS[normalized]) return STATUS_LABELS[normalized];

  const words = normalized
    .replace(new RegExp(`^${CUSTOM_STATUS_PREFIX}`), "")
    .split(/[_-]+/)
    .filter(Boolean);

  return words.length
    ? words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ")
    : normalized.charAt(0).toUpperCase() + normalized.slice(1);
};

/**
 * Build one normalized workflow row from either a plain key (array entry)
 * or an object. Canonical keys and owner-added `custom_*` keys are kept;
 * anything else is an unrecognized legacy spelling and is dropped.
 */
function normalizeRow(entry) {
  const raw =
    entry && typeof entry === "object" ? entry : { key: String(entry || "") };

  const key = String(raw.key || "").trim().toLowerCase();

  if (!WORKFLOW_KEYS.includes(key) && !isCustomKey(key)) return null;

  const label = String(raw.label ?? "").trim().slice(0, MAX_LABEL);
  const custom = isCustomKey(key);

  return {
    key,
    label: label || canonicalLabel(key),
    ...(raw.enabled === false ? { enabled: false } : {}),
    ...(custom ? { custom: true } : {}),
  };
}

/** Normalize one workflow list: known/custom keys only, deduped, in order. */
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

/** The KIND(s) a list's Orders/Bookings/All tab is showing. */
export function kindForRecordType(type) {
  const normalized = String(type || "").trim().toLowerCase();

  if (normalized === "order") return "orders";
  if (normalized === "booking") return "bookings";

  return "all";
}

/**
 * Legacy status spellings that older records may still carry. They are not
 * editable in Settings, but they belong to the canonical step they were
 * historically grouped under, so a stage still finds them after the owner
 * rearranges or renames the workflow.
 */
const STATUS_ALIASES = {
  pending: ["on_hold", "hold", "paused", "awaiting", "review"],
  confirmed: ["assigned"],
  preparing: ["processing", "in_progress"],
  ready: ["dispatched"],
  in_transit: ["out_for_delivery"],
  delivered: [],
};

/*
 * Reverse the alias table once. A legacy status should wear the label of the
 * step it now belongs to ("processing" -> the configured Preparing label),
 * not its raw stored spelling.
 */
const ALIAS_TO_CANONICAL = Object.entries(STATUS_ALIASES).reduce(
  (map, [key, aliases]) => {
    for (const alias of aliases) map[alias] = key;

    return map;
  },
  Object.create(null),
);

/**
 * The stage tabs a tenant's workflow produces.
 *
 * `kind` is "orders", "bookings" or "all". A single kind keeps the order and
 * labels configured in Settings. "all" unions both workflows in canonical
 * order; when the two panes renamed the same key differently, the tab shows
 * both labels ("New / Requested") instead of silently dropping one tenant's
 * wording.
 *
 * Hidden steps are omitted. Their records are not lost: {@link withOrphanStage}
 * adds a final bucket for every status no visible step claims.
 *
 * `completed` and `cancelled` are always appended as the terminal steps. They
 * are not re-orderable or hideable - the settings editor says so, and the
 * money/invoice lifecycle depends on always being able to reach them.
 */
export function buildStages(resolved, kind = "orders") {
  const kinds = kind === "all" ? ["orders", "bookings"] : [kind];

  const byKey = new Map();

  for (const workflowKind of kinds) {
    const rows = Array.isArray(resolved?.[workflowKind])
      ? resolved[workflowKind]
      : [];

    for (const row of rows) {
      if (row.enabled === false) continue;

      const label = row.label || canonicalLabel(row.key);

      if (byKey.has(row.key)) {
        if (kind === "all") {
          const existing = byKey.get(row.key);
          existing.labels.add(label);
          existing.label = [...existing.labels].join(" / ");
        }

        continue;
      }

      byKey.set(row.key, {
        key: row.key,
        label,
        labels: new Set([label]),
        statuses: [row.key, ...(STATUS_ALIASES[row.key] || [])],
      });
    }
  }

  /*
   * For one workflow, insertion order is exactly what the owner arranged.
   * For "all", canonical steps follow their fixed order first; custom steps
   * keep the order in which they first appear across the two workflows.
   */
  const ordered =
    kind === "all"
      ? [
          ...WORKFLOW_KEYS.filter((key) => byKey.has(key)).map((key) =>
            byKey.get(key),
          ),
          ...[...byKey.keys()]
            .filter((key) => isCustomKey(key))
            .map((key) => byKey.get(key)),
        ]
      : [...byKey.values()];

  return [
    ...ordered.map(({ key, label, statuses }) => ({ key, label, statuses })),
    {
      key: "completed",
      label: STATUS_LABELS.completed,
      statuses: ["completed"],
      terminal: true,
    },
    {
      key: "cancelled",
      label: resolved?.cancelled?.label || STATUS_LABELS.cancelled,
      statuses: ["cancelled"],
      terminal: true,
      cancelled: true,
    },
  ];
}

/** Append the catch-all stage that owns hidden/unknown statuses. */
export function withOrphanStage(stages) {
  return [
    ...stages,
    {
      key: "orphan",
      label: "Other / Unmapped",
      statuses: [],
      orphan: true,
    },
  ];
}

/** A status -> stage-key map for the visible stages of one list view. */
export function buildStageStatusMap(stages) {
  const map = Object.create(null);

  for (const stage of stages) {
    if (stage.orphan) continue;

    for (const status of stage.statuses || []) {
      map[status] = stage.key;
    }
  }

  return map;
}

/** The stage key that owns a stored status, or "orphan" when none does. */
export function stageKeyForStatus(stages, status) {
  const normalized = String(status || "")
    .trim()
    .toLowerCase();

  for (const stage of stages) {
    if (stage.orphan) continue;

    if ((stage.statuses || []).includes(normalized)) return stage.key;
  }

  return "orphan";
}

/** The enabled steps of a resolved workflow, in configured order. */
export function enabledSteps(resolved, kind) {
  const rows = resolved?.[kind];

  return Array.isArray(rows) ? rows.filter((row) => row.enabled !== false) : [];
}

/** Resolve a stored status to its canonical key (legacy aliases included). */
export function canonicalStatusKey(status) {
  const normalized = String(status || "")
    .trim()
    .toLowerCase();

  return ALIAS_TO_CANONICAL[normalized] || normalized;
}

/**
 * The status key a tenant may write for one workflow kind.
 *
 * Terminal keys are always valid. Every other key must be present in the
 * tenant's resolved workflow, including hidden steps: hiding a step removes
 * it from new choices but must not invalidate records already saved on it.
 * Legacy aliases resolve to their canonical step so old records remain
 * writable through the current UI.
 */
export function resolveTenantStatus(resolved, kind, status) {
  const normalized = String(status || "")
    .trim()
    .toLowerCase();

  if (!normalized) return null;

  const key = canonicalStatusKey(normalized);

  if (TERMINAL_STATUSES.includes(key)) return key;

  const rows = resolved?.[kind];

  if (!Array.isArray(rows)) return null;

  const row = rows.find((candidate) => candidate.key === key);

  return row?.key || null;
}

/** Human label for one canonical key under a tenant's resolved config. */
export function getStatusLabel(resolved, kind, key) {
  const canonical = canonicalStatusKey(key);

  if (!canonical) return "";

  if (TERMINAL_STATUSES.includes(canonical)) {
    if (canonical === "cancelled") {
      return resolved?.cancelled?.label || STATUS_LABELS.cancelled;
    }

    return STATUS_LABELS[canonical];
  }

  const rows = resolved?.[kind];

  const row = Array.isArray(rows)
    ? rows.find((candidate) => candidate.key === canonical)
    : null;

  return row?.label || canonicalLabel(canonical);
}

/**
 * Add the record's current status to a Select's option list when the
 * workflow no longer carries it (a step hidden after the record was raised,
 * or a legacy spelling). Without it the control shows a blank value. The
 * synthetic option is disabled: it describes the record, it does not put a
 * hidden step back into the workflow.
 */
export function withCurrentStatusOption(options, resolved, kind, status) {
  const list = Array.isArray(options) ? options : [];
  const current = canonicalStatusKey(status);

  if (!current || list.some((option) => option.value === current)) {
    return list;
  }

  return [
    {
      value: current,
      label: `${getStatusLabel(resolved, kind, current)} (not in workflow)`,
      disabled: true,
    },
    ...list,
  ];
}

/**
 * The status options a record may be set to, per kind.
 *
 * The tenant's enabled workflow is the only gate. In particular, a step is
 * not hidden just because the record's mode is pickup or dine-in - owners
 * must be able to move any record through every step they left visible in
 * Settings. Hide unused steps (e.g. in transit / delivered) in Settings
 * instead of relying on the record mode.
 *
 * `completed` and `cancelled` are appended - terminal money states are not
 * workflow steps to reorder, but they remain the option list's tail so a
 * bill can always be closed. Pass `includeTerminal: false` to drop them
 * (the stepper builds its own visual steps and never lists `cancelled`).
 */
export function statusOptionsForKind(
  resolved,
  kind,
  { includeTerminal = true } = {},
) {
  if (!resolved) return null;

  const rows = enabledSteps(resolved, kind).map((row) => ({
    value: row.key,
    label: row.label,
  }));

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
