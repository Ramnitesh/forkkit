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
  "laundry",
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
  "pet_grooming",
  "laundry",
  "local_services",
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
  "laundry",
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

/*
 * Retail / lifestyle storefronts - the product shops that carry a wishlist
 * (boutique, florist, stationery, gift shop, local shop, home decor ...).
 *
 * Listed by both the industry slug (the tenant's real identity) and the
 * storefront template slug it resolves to. Several industries share one
 * template - local-shop, gift-shop, home-decor and the free-text "other" all
 * resolve to `retail` - so gating on the template alone hides the wishlist
 * from a boutique, florist or stationery shop even though their layout already
 * renders it. The industry wins; the template keeps tenants created before
 * `industry` existed working.
 */
export const WISHLIST_TEMPLATES = [
  "retail",
  "boutique",
  "florist",
  "florist_shop",
  "stationery",
];

export const WISHLIST_INDUSTRIES = [
  "retail",
  "boutique",
  "florist",
  "florist-shop",
  "local-shop",
  "gift-shop",
  "home-decor",
  "stationery",
  "other",
];

/**
 * Whether a storefront is a retail/lifestyle shop and therefore has a
 * wishlist. Resolved from the industry first, falling back to the template,
 * so the answer follows the business type rather than the single template slug
 * the layout happens to share.
 */
export function supportsWishlist(template, industry) {
  return [industry, template]
    .map((value) => String(value || "").toLowerCase())
    .some(
      (key) =>
        Boolean(key) &&
        (WISHLIST_TEMPLATES.includes(key) || WISHLIST_INDUSTRIES.includes(key)),
    );
}

/*
 * Scheduling capability.
 *
 * Checkout only asks a customer to pick a date and time when that slot is
 * the point of the purchase. It is not a universal field:
 *   - always-open shops (retail, florist, stationery ...) serve whenever the
 *     customer walks in, and hotels run a 24-hour desk, so there is no time
 *     for the customer to choose;
 *   - delivery/pickup kitchens (restaurants, tiffin, cloud kitchens, fresh
 *     market) dispatch as soon as the order is placed - a picker was noise.
 * The businesses that DO run on a chosen time are salons, spas, gyms and
 * local services (a scheduled visit). Those are the ones this gate allows.
 */

/** Templates whose checkout should collect a date and time. */
export const SCHEDULING_TEMPLATES = ["salon", "spa", "gym", "local_services", "pet_grooming", "laundry"];

/** Whether checkout should offer the customer a date/time picker. */
export function supportsScheduling(template) {
  return SCHEDULING_TEMPLATES.includes(String(template || "").toLowerCase());
}

/**
 * Templates where the appointment IS the order, so the chosen date/time is
 * mandatory rather than optional. Salon and spa treatments, gym sessions.
 */
export const APPOINTMENT_TEMPLATES = ["salon", "spa"];

/** Whether a missing date/time should block checkout for this template. */
export function requiresScheduling(template) {
  return APPOINTMENT_TEMPLATES.includes(String(template || "").toLowerCase());
}

export function supportsOrders(template) {
  return ORDER_TEMPLATES.includes(String(template || "").toLowerCase());
}

export function supportsBookings(template) {
  return BOOKING_TEMPLATES.includes(String(template || "").toLowerCase());
}

/**
 * Storefront booking entry points follow the bookings/resource entitlement,
 * never the template slug. The "Bookings, Appointments & Resources" feature
 * covers tables, rooms and seats, so a bakery with that feature enabled gets
 * the same booking CTA as a restaurant - even before its first resource is
 * added.
 */
export function canUseStorefrontBookings({ bookingsEnabled } = {}) {
  return bookingsEnabled === true;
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
