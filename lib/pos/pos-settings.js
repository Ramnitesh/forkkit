/*
 * Per-tenant POS behavior.
 *
 * The register's fulfillment switch (Dine-in / Pickup / Delivery) and the
 * storefront cart used to be fixed by the business template. A restaurant
 * that only does takeaway had no way to hide Dine-in, and a bakery could not
 * opt into Delivery. This stores the tenant's chosen subset on
 * `tenants.posSettings` (jsonb):
 *
 *   {
 *     modes: ["pickup", "delivery"],
 *     statusOnPayment: "keep",
 *     guestDineIn: true,
 *     scheduleOrders: false
 *   }
 *
 * `guestDineIn` lets a shopper place a dine-in order from the cart without
 * signing in. It is stored only when switched on. `scheduleOrders` is the cart's
 * date and time picker: on by default, and stored only when switched off.
 *
 * Appointment/booking registers keep their mode from the business type and
 * never expose the fulfillment switch.
 *
 * `statusOnPayment` keeps money and fulfilment independent. Collecting a
 * payment never has to complete an order; an owner can opt into a status move
 * if that suits their counter. The stored value is only an override: the
 * register still intersects `modes` with what the business type supports.
 * Clearing it (or storing an empty / unusable value) falls back to the
 * template defaults.
 */

import { requiresScheduling, supportsScheduling } from "@/lib/business/business-capabilities";
import { DELIVERY_ONLY_STATUSES, isTerminalStatus } from "@/lib/orders/order-status";
import {
  canonicalStatusKey,
  resolveOrderStatusSettings,
  resolveTenantStatus,
} from "@/lib/orders/order-status-config";

export const POS_FULFILLMENT_MODES = ["dine-in", "pickup", "delivery"];

/*
 * Legacy fallback choices for records saved before a tenant had a status
 * workflow. Settings now offers the tenant's configured statuses instead;
 * `keep` is the deliberate default because payment and order status are
 * separate facts.
 */
export const POS_STATUS_ON_PAYMENT = [
  "keep",
  "ready",
  "in_transit",
  "delivered",
  "completed",
];

export const STATUS_ON_PAYMENT_LABELS = {
  keep: "Keep current status",
  ready: "Move to Ready",
  in_transit: "Move to In transit (delivery only)",
  delivered: "Move to Delivered (delivery only)",
  completed: "Move to Completed",
};

const lower = (value) =>
  String(value || "")
    .trim()
    .toLowerCase();

export function isPosFulfillmentMode(value) {
  return POS_FULFILLMENT_MODES.includes(lower(value));
}

/**
 * Clamp an arbitrary stored/requested value into the canonical shape. Modes
 * are resolved against the business type's supported set by the callers, so
 * an empty list here simply means "use the template defaults".
 */
export function normalizePosSettings(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;

  const modes = [];

  for (const value of Array.isArray(input.modes) ? input.modes : []) {
    const mode = lower(value);

    if (POS_FULFILLMENT_MODES.includes(mode) && !modes.includes(mode)) {
      modes.push(mode);
    }
  }

  const requestedStatus = lower(input.statusOnPayment);
  const isStatusKey =
    requestedStatus === "keep" ||
    /^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(requestedStatus);
  const statusOnPayment = isStatusKey ? requestedStatus : "keep";

  return {
    modes,
    statusOnPayment,
    ...(input.guestDineIn === true ? { guestDineIn: true } : {}),
    ...(input.scheduleOrders === false ? { scheduleOrders: false } : {}),
  };
}

/** True when a checkout in this mode asks the shopper for a date and time. */
export function offersScheduling(tenant, mode) {
  if (!supportsScheduling(tenant?.template)) return false;
  /* An appointment is its time, so no setting can take it away. */
  if (mode === "appointment" || requiresScheduling(tenant.template)) return true;
  return mode !== "dine-in" && normalizePosSettings(tenant.posSettings)?.scheduleOrders !== false;
}

/** True when the business lets dine-in shoppers order without signing in. */
export function allowsGuestDineIn(tenant) {
  return normalizePosSettings(tenant?.posSettings)?.guestDineIn === true;
}

/**
 * Resolve the tenant's effective fulfillment modes, restricted to the modes
 * their business type supports. The result keeps the order of `allowedModes`
 * so the first entry stays the safest default for a fresh register.
 */
export function resolvePosModes(tenant, allowedModes = POS_FULFILLMENT_MODES) {
  const allowed = (Array.isArray(allowedModes) ? allowedModes : [])
    .map(lower)
    .filter((mode, index, list) => {
      return (
        POS_FULFILLMENT_MODES.includes(mode) && list.indexOf(mode) === index
      );
    });

  if (!allowed.length) return [];

  const stored = normalizePosSettings(tenant?.posSettings)?.modes;

  /* An empty saved list is "no override", not "every mode". */
  if (!stored?.length) return allowed;

  const selected = allowed.filter((mode) => stored.includes(mode));

  return selected.length ? selected : allowed;
}

/**
 * The tenant's configured status move on payment, clamped to a status the
 * tenant's workflow actually knows. A step hidden in Settings stays a valid
 * stored value; a step deleted from the workflow falls back to "keep".
 */
export function resolveStatusOnPaymentSetting(tenant, statusConfig = null) {
  const stored = normalizePosSettings(tenant?.posSettings)?.statusOnPayment;

  if (!stored || stored === "keep") return "keep";

  const config = statusConfig || resolveOrderStatusSettings(tenant);
  const target = resolveTenantStatus(config, "orders", stored);

  /* Cancelling is never a consequence of collecting money. */
  return target && target !== "cancelled" ? target : "keep";
}

/*
 * Decide whether a successful payment should also move the ORDER status.
 *
 * Money and fulfilment are separate facts. A paid order can still be pending,
 * packing, in transit or delivered, and an unpaid order can legitimately be
 * completed first. Only an explicit owner setting bridges them.
 *
 * Terminal records are never moved by a payment: charging a completed-but-
 * unpaid bill is supported, and moving it back to an open step would demand a
 * privileged reset and unwind money that was just collected. Delivery-only
 * steps are ignored on pickup/dine-in orders instead of being rejected by the
 * server after the money has already been taken.
 */
export function resolveStatusOnPayment({
  statusOnPayment,
  mode,
  currentStatus,
  statusConfig = null,
  kind = "orders",
} = {}) {
  const requested = lower(statusOnPayment);

  if (!requested || requested === "keep") {
    return { status: null, skipped: null };
  }

  const target = statusConfig
    ? resolveTenantStatus(statusConfig, kind, requested)
    : POS_STATUS_ON_PAYMENT.includes(requested)
      ? requested
      : null;

  if (!target || target === "cancelled" || isTerminalStatus(currentStatus)) {
    return { status: null, skipped: null };
  }

  if (
    DELIVERY_ONLY_STATUSES.includes(canonicalStatusKey(target)) &&
    lower(mode) !== "delivery"
  ) {
    return { status: null, skipped: "delivery-only" };
  }

  if (canonicalStatusKey(currentStatus) === canonicalStatusKey(target)) {
    return { status: null, skipped: null };
  }

  return { status: target, skipped: null };
}
