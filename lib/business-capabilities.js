import { SERVICE_TEMPLATES } from "@/lib/product-types";

/**
 * Business-type capabilities used across the dashboard.
 *
 * The template string mirrors the value stored on the `tenants` row and the
 * platform's BUSINESS_TYPES list. These decide what the Orders & Appointments
 * page shows (orders vs bookings vs both) and whether delivery fee applies.
 *
 * Capability split by template:
 *   - Orders + appointments BOTH: restaurant, cafe
 *   - Orders ONLY: bakery, tiffin, cloud_kitchen, fresh_market
 *   - Appointments ONLY: salon, spa
 *
 * Record classification itself is driven by the record's `mode` field (see
 * classifyRecordType below): "booking" | "appointment" | "reservation" are
 * bookings, "pickup" | "delivery" | "dine-in" are orders even when a
 * scheduledAt slot is present.
 */

/** Templates that take customer orders (products / services without a slot). */
export const ORDER_TEMPLATES = [
  "restaurant",
  "cafe",
  "bakery",
  "tiffin",
  "cloud_kitchen",
  "fresh_market",
];

/** Templates with a booking flow (table, appointment, reservation). */
export const BOOKING_TEMPLATES = ["restaurant", "cafe", "salon", "spa"];

/** Templates that offer delivery mode and therefore a delivery fee. */
export const DELIVERY_TEMPLATES = [
  "restaurant",
  "cafe",
  "bakery",
  "tiffin",
  "cloud_kitchen",
  "fresh_market",
];

export function supportsOrders(template) {
  return ORDER_TEMPLATES.includes(String(template || "").toLowerCase());
}

export function supportsBookings(template) {
  return BOOKING_TEMPLATES.includes(String(template || "").toLowerCase());
}

export function supportsDelivery(template) {
  return DELIVERY_TEMPLATES.includes(String(template || "").toLowerCase());
}

/**
 * Complete capability map for one template. Service templates (salon/spa)
 * are treated as appointment-only and never charge delivery.
 */
export function getRecordCapabilities(template) {
  const normalized = String(template || "").toLowerCase();

  const isService = SERVICE_TEMPLATES.includes(normalized);

  return {
    hasBookings: supportsBookings(normalized),
    hasOrders: isService ? false : supportsOrders(normalized),
    hasDelivery: isService ? false : supportsDelivery(normalized),
    isService,
  };
}
