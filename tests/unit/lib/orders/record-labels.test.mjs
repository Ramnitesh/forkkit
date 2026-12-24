import assert from "node:assert/strict";
import test from "node:test";

import { recordCreatedLabel } from "../../../../lib/orders/record-labels.js";

test("a service business's record is an appointment, even with the retail default mode", () => {
  assert.equal(recordCreatedLabel("salon", "pickup"), "Appointment created");
  assert.equal(recordCreatedLabel("clinic", ""), "Appointment created");
  assert.equal(recordCreatedLabel("salon", "appointment"), "Appointment created");
});

test("a shop's record is an order with how it is fulfilled", () => {
  assert.equal(recordCreatedLabel("retail", "pickup"), "Order created (Pickup)");
  assert.equal(recordCreatedLabel("restaurant", "dine-in"), "Order created (Dine-in)");
  assert.equal(recordCreatedLabel("restaurant", "delivery"), "Order created (Delivery)");
});

test("bookings and reservations keep their own name", () => {
  assert.equal(recordCreatedLabel("hotel", "booking"), "Booking created");
  assert.equal(recordCreatedLabel("restaurant", "reservation"), "Reservation created");
});
