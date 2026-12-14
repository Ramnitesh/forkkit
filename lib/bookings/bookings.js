/* =========================================================
   RESOURCE → BOOKING → ORDER

   A booking is the time-bound claim on a resource (table, room,
   chair, seat, parking spot, workstation, equipment). The order is
   the bill / fulfilment record and may be linked with `bookingId`.
   Bookings can exist without an order, and one booking can own
   several orders (initial charge plus extras).

   Scheduling fields deliberately stay `text` for now, matching the
   existing `orders.scheduledAt`/`checkOut` convention. Moving them
   to `timestamptz` is a separate migration because the current
   availability engine compares naive-local wall-clock strings.
========================================================= */

export {
  BOOKING_TYPES,
  BOOKING_SOURCES,
  BOOKING_COLUMNS,
  BOOKING_PROJECTION,
  normalizeBookingType,
  normalizeBookingSource,
  normalizeResourceIds,
  normalizeResourceSelections,
  resourceQuantityMap,
  normalizeBookingStatus,
} from "./booking-fields.js";
export { getResourceBookingAvailability, applyResourcePricing } from "./booking-resource-availability.js";
export {
  createBooking,
  getBookingById,
  getBookingResourceIds,
  getBookingResourceQuantities,
  setBookingResources,
} from "./booking-store.js";
export { backfillBookings } from "./booking-backfill.js";
