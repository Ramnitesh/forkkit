import { isServiceTemplate } from "../catalog/product-types.js";

const BOOKING_LABELS = { booking: "Booking", appointment: "Appointment", reservation: "Reservation" };
const ORDER_LABELS = { pickup: "Pickup", delivery: "Delivery", "dine-in": "Dine-in" };

/*
 * What a record is called in its activity: "Appointment created" for a salon or service
 * business, "Order created (Pickup)" for a shop. A service business's record that carries
 * the retail default mode "pickup" is still an appointment, not a pickup.
 */
export function recordCreatedLabel(template, mode) {
  const key = String(mode || "").trim().toLowerCase();

  if (BOOKING_LABELS[key]) return `${BOOKING_LABELS[key]} created`;
  if (isServiceTemplate(template) && (!key || key === "pickup")) return "Appointment created";

  return ORDER_LABELS[key] ? `Order created (${ORDER_LABELS[key]})` : "Order created";
}
