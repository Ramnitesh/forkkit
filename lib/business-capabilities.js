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
 *   - Orders ONLY: bakery, tiffin, cloud_kitchen, fresh_market, and the
 *     retail/lifestyle templates (retail, boutique, florist, stationery, ...)
 *   - Appointments ONLY: salon, spa, gym, hotel, guest_house, coworking
 *
 * Hotels and coworking spaces take reservations rather than "appointments",
 * but from the record engine's point of view both are bookings: they need a
 * date/slot and are confirmed by the business. Treating them as bookings is
 * what lets the storefront's room/space search reuse the one booking flow
 * instead of a parallel system.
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
  "ice_cream",
  "retail",
  "boutique",
  "florist",
  "florist_shop",
  "stationery",
  "local_services",
  /*
   * Hotels and guest houses sell rooms (bookings) *and* a food menu
   * (orders/room service), mirroring restaurant (menu + table booking).
   * They are not in DELIVERY_TEMPLATES: room service is not a delivery
   * order, so no delivery fee is charged.
   */
  "hotel",
  "guest_house",
];

/** Templates with a booking flow (table, appointment, room, reservation). */
export const BOOKING_TEMPLATES = [
  "restaurant",
  "cafe",
  "salon",
  "spa",
  "gym",
  "hotel",
  "guest_house",
  "coworking",
];

/** Templates that offer delivery mode and therefore a delivery fee. */
export const DELIVERY_TEMPLATES = [
  "restaurant",
  "cafe",
  "bakery",
  "tiffin",
  "cloud_kitchen",
  "fresh_market",
  "ice_cream",
  "retail",
  "boutique",
  "florist",
  "florist_shop",
  "stationery",
  "local_services",
];

/**
 * Storefronts that are effectively open around the clock, so opening hours are
 * noise rather than information:
 *   - Retail / lifestyle shops take online orders at any hour, and
 *   - Hotels / guest houses run a 24-hour desk and take bookings online.
 *
 * Listed by both template slug and the industry slugs that resolve to them, so
 * a tenant created before `industry` existed still matches.
 */
export const ALWAYS_OPEN_TEMPLATES = [
  // Retail / lifestyle
  "retail",
  "boutique",
  "florist",
  "florist_shop",
  "stationery",
  // Spaces & accommodation
  "hotel",
  "guest_house",
  // Industry slugs that map to the above
  "local-shop",
  "gift-shop",
  "home-decor",
  "florist-shop",
  "guest-house",
];

/** Whether a template/industry should hide opening hours on the storefront. */
export function isAlwaysOpenTemplate(template) {
  return ALWAYS_OPEN_TEMPLATES.includes(String(template || "").toLowerCase());
}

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
