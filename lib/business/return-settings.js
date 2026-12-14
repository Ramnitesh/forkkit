/*
 * Per-tenant return policy.
 *
 * Stored on `tenants.returnSettings` (jsonb) and normalized on every write
 * and read, so a half-formed value from an older client can never widen what
 * customers are allowed to ask for. The customer order page reads the same
 * resolver to decide whether to offer "Request a return".
 *
 * Shape:
 *   {
 *     enabled: boolean,     // accept return requests at all
 *     windowDays: number,   // days after the order within which one is allowed
 *     policy: string,       // short policy text shown to customers
 *   }
 *
 * Everything is optional; an absent/legacy value resolves to the defaults
 * (returns off).
 */

export const MIN_WINDOW_DAYS = 1;
export const MAX_WINDOW_DAYS = 60;
export const MAX_POLICY = 800;

export const DEFAULT_RETURN_SETTINGS = {
  enabled: false,
  windowDays: 7,
  policy: "",
};

const clampDays = (value) => {
  const n = Math.round(Number(value));

  if (!Number.isFinite(n)) return DEFAULT_RETURN_SETTINGS.windowDays;

  return Math.min(MAX_WINDOW_DAYS, Math.max(MIN_WINDOW_DAYS, n));
};

/**
 * Clamp an arbitrary stored/requested value into the canonical shape.
 * Idempotent: normalizing a normalized value returns the same value.
 */
export function normalizeReturnSettings(value) {
  const raw =
    value && typeof value === "object" && !Array.isArray(value) ? value : {};

  return {
    enabled: Boolean(raw.enabled),
    windowDays: clampDays(
      raw.windowDays ?? DEFAULT_RETURN_SETTINGS.windowDays,
    ),
    /*
     * Keep the text exactly as typed, including a space between words or at
     * the end. Trimming on every render removes a trailing space before the
     * next character arrives, so the policy could never be typed normally.
     * Only a whitespace-only value is treated as empty.
     */
    policy: (() => {
      const text = String(raw.policy ?? "").slice(0, MAX_POLICY);

      return text.trim() ? text : "";
    })(),
  };
}

/** Resolve the effective return settings for a tenant row/object. */
export function resolveReturnSettings(tenant) {
  return normalizeReturnSettings(tenant?.returnSettings);
}

/*
 * The lifecycle of a return request. "requested" is the only status the
 * customer creates; the business moves it to approved/rejected, and a
 * completed return records that the goods came back.
 */
export const RETURN_STATUSES = ["requested", "approved", "rejected", "completed"];

/*
 * Live statuses. A customer may not open a second request while one is
 * requested or approved; a rejected one can be re-requested.
 */
export const OPEN_RETURN_STATUSES = ["requested", "approved"];

export function normalizeReturnStatus(value) {
  const status = String(value || "").trim().toLowerCase();

  return RETURN_STATUSES.includes(status) ? status : null;
}

/*
 * Statuses that mean the customer has the goods, which is the earliest a
 * return can be asked for. "pending"/"confirmed"/"preparing" are still in
 * flight - cancellable, not returnable.
 */
const RETURNABLE_STATUSES = ["delivered", "completed"];

/**
 * Whether this order may have a return requested against it, and why not.
 *
 * Pure and shared by the customer page (to show/hide the button) and the
 * POST handler (to refuse a hand-rolled request), so the button and the
 * server can never disagree.
 */
export function canRequestReturn(order, tenant, { now = Date.now() } = {}) {
  const settings = resolveReturnSettings(tenant);

  if (!settings.enabled) {
    return { allowed: false, reason: "This store does not accept returns." };
  }

  const status = String(order?.status || "").toLowerCase();

  if (!RETURNABLE_STATUSES.includes(status)) {
    return {
      allowed: false,
      reason: "Returns can be requested once the order is delivered.",
    };
  }

  const placed = new Date(order?.createdAt || 0).getTime();

  if (Number.isFinite(placed) && placed > 0) {
    const elapsedDays = (now - placed) / (1000 * 60 * 60 * 24);

    if (elapsedDays > settings.windowDays) {
      return {
        allowed: false,
        reason: `The ${settings.windowDays}-day return window has passed.`,
      };
    }
  }

  return { allowed: true, reason: "" };
}
