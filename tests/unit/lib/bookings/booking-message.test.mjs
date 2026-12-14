import assert from "node:assert/strict";
import test from "node:test";
import { buildBookingMessage } from "../../../../lib/bookings/booking-message.js";

const booking = {
  bookingId: "abcdef12-0000",
  tenant: { name: "Sea View" },
  bookingType: "room",
  scheduledAt: "2030-04-10T12:00:00",
  isStay: true,
  checkOutDate: "2030-04-12",
  stayNights: 2,
  stayDetails: { rooms: 1 },
  stayTimes: {},
  validatedResourceIds: ["r1"],
  selectedResourceName: "Deluxe",
  normalizedCustomer: { guests: 2 },
  service: null,
  serviceAddons: [],
  servicePrice: 0,
  total: 2000,
  membershipDiscount: 200,
  payable: 1800,
  walletApplied: 300,
  couponBonusApplied: 0,
};

test("a stay message lists the nights, the room and what is due at the venue", () => {
  const message = buildBookingMessage(booking);

  for (const line of [
    "📅 *New Booking #ABCDEF12*",
    "👋 *Hi Sea View!*",
    "🏨 *Booking:* Room Booking",
    "🏨 *Check-out:* 2030-04-12",
    "🌙 *Nights:* 2",
    "🚪 *Room:* Deluxe",
    "👥 *Guests:* 2",
    "👑 *Membership Discount:* -₹200",
    "💳 *Paid from wallet: ₹300*",
    "✅ *Due at venue: ₹1,500*",
    "🏨 *Please confirm the room availability for the selected dates.*",
  ]) {
    assert.ok(message.includes(line), `missing: ${line}`);
  }
});

test("a free appointment has no price lines", () => {
  const message = buildBookingMessage({
    ...booking,
    bookingType: "appointment",
    isStay: false,
    validatedResourceIds: [],
    total: 0,
  });

  assert.ok(message.includes("💆 *Please confirm the appointment availability.*"));
  assert.ok(!message.includes("Check-out"));
  assert.ok(!message.includes("₹"));
});
