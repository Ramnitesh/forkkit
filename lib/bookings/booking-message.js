/*
 * The WhatsApp message a new booking sends to the business. Used by
 * POST /api/booking.
 */
import { formatDateTime } from "../utils.js";
import { formatTimeShort } from "../business/business-hours.js";

export function buildBookingMessage({
  bookingId,
  tenant,
  bookingType,
  scheduledAt,
  isStay,
  checkOutDate,
  stayNights,
  stayDetails,
  stayTimes,
  validatedResourceIds,
  selectedResourceName,
  normalizedCustomer,
  service,
  serviceVariant,
  serviceAddons,
  servicePrice,
  occasion,
  notes,
  validatedStaffId,
  selectedStaffName,
  total,
  membershipDiscount,
  payable,
  walletApplied,
  couponBonusApplied,
}) {
  const lines = [];

  lines.push(`📅 *New Booking #${bookingId.slice(0, 8).toUpperCase()}*`);

  lines.push("");

  lines.push(`👋 *Hi ${tenant.name}!*`);

  lines.push("");

  /* -------------------------------------------------------
    BOOKING TYPE
  ------------------------------------------------------- */

  const bookingTypeMap = {
    table: {
      label: "Table Reservation",
      icon: "🪑",
    },

    spot: {
      label: "Spot Reservation",
      icon: "📍",
    },

    appointment: {
      label: "Appointment",
      icon: "💆",
    },

    meal: {
      label: "Meal Planning",
      icon: "🍱",
    },

    room: {
      label: "Room Booking",
      icon: "🏨",
    },

    reservation: {
      label: "Reservation",
      icon: "🏨",
    },

    scheduled_order: {
      label: "Scheduled Order",
      icon: "🛵",
    },
  };

  const type = bookingTypeMap[bookingType] || bookingTypeMap.table;

  lines.push(`${type.icon} *Booking:* ${type.label}`);

  /* -------------------------------------------------------
    DATE / TIME
  ------------------------------------------------------- */

  lines.push(`🕐 *Scheduled:* ${formatDateTime(scheduledAt)}`);

  /* -------------------------------------------------------
    STAY (check-out / nights)
  ------------------------------------------------------- */

  if (isStay) {
    if (checkOutDate) {
      lines.push(`🏨 *Check-out:* ${checkOutDate}`);
    }

    if (stayNights) {
      lines.push(`🌙 *Nights:* ${stayNights}`);
    }

    if (stayDetails?.rooms) {
      lines.push(`🚪 *Rooms:* ${stayDetails.rooms}`);
    }

    if (stayDetails?.checkInTime || stayDetails?.checkOutTime) {
      lines.push(
        `🕐 *Stay times:* check-in ${formatTimeShort(stayTimes.checkIn)} · check-out ${formatTimeShort(stayTimes.checkOut)}`,
      );
    }
  }

  /* -------------------------------------------------------
    RESOURCE (room / table)
  ------------------------------------------------------- */

  if (validatedResourceIds.length > 0) {
    lines.push(
      `🚪 *${validatedResourceIds.length === 1 ? "Room" : "Rooms"}:* ${selectedResourceName}`,
    );
  }

  /* -------------------------------------------------------
    GUESTS
  ------------------------------------------------------- */

  if (normalizedCustomer.guests !== null && normalizedCustomer.guests > 0) {
    lines.push(`👥 *Guests:* ${normalizedCustomer.guests}`);
  }

  /* -------------------------------------------------------
    TABLE NUMBER
  ------------------------------------------------------- */

  /*
   * Only include table number if the customer explicitly
   * supplied one.
   */
  if (normalizedCustomer.tableNumber) {
    lines.push(`🪑 *Table Number:* ${normalizedCustomer.tableNumber}`);
  }

  /* -------------------------------------------------------
    SERVICE
  ------------------------------------------------------- */

  if (service?.name) {
    lines.push("");

    lines.push("💆 *Selected Service*");

    lines.push(`🔹 *${service.name}*`);

    if (serviceVariant) {
      lines.push(`   🏷️ ${serviceVariant}`);
    }

    if (serviceAddons.length > 0) {
      lines.push(
        `   ➕ ${serviceAddons
          .map((addon) =>
            addon.price
              ? `${addon.name} (+₹${addon.price.toLocaleString("en-IN")})`
              : addon.name,
          )
          .join(", ")}`,
      );
    }

    if (service.serviceType) {
      lines.push(`   👤 ${service.serviceType}`);
    }

    if (servicePrice > 0) {
      lines.push(`   💰 ₹${servicePrice.toLocaleString("en-IN")}`);
    }
  }

  /* -------------------------------------------------------
    OCCASION
  ------------------------------------------------------- */

  if (occasion) {
    lines.push("");

    lines.push(`🎉 *Occasion:* ${occasion}`);
  }

  /* -------------------------------------------------------
    NOTES
  ------------------------------------------------------- */

  if (notes) {
    lines.push("");

    lines.push("📝 *Booking Notes*");

    lines.push(notes);
  }

  /* -------------------------------------------------------
    STAFF
  ------------------------------------------------------- */

  if (validatedStaffId) {
    if (selectedStaffName) {
      lines.push(`👤 *Requested Staff:* ${selectedStaffName}`);
    }
  }

  /* -------------------------------------------------------
    TOTAL
  ------------------------------------------------------- */

  if (total > 0) {
    lines.push("");

    lines.push(`💰 *Service Price: ₹${total.toLocaleString("en-IN")}*`);

    if (membershipDiscount > 0) {
      lines.push(`👑 *Membership Discount:* -₹${membershipDiscount.toLocaleString("en-IN")}`);
    }

    lines.push(`💰 *Payable: ₹${payable.toLocaleString("en-IN")}*`);

    if (walletApplied > 0) {
      lines.push(`💳 *Paid from wallet: ₹${walletApplied.toLocaleString("en-IN")}*`);
    }

    /* Named separately so the tenant sees a coupon bonus come off a
       booking they were never told about. */
    if (couponBonusApplied > 0) {
      lines.push(
        `🎁 *Coupon bonus applied:* -₹${couponBonusApplied.toLocaleString("en-IN")}`,
      );
    }

    const dueAtVenue = Math.max(0, payable - walletApplied);

    if (dueAtVenue > 0) {
      lines.push(`✅ *Due at venue: ₹${dueAtVenue.toLocaleString("en-IN")}*`);
    }
  }

  /* -------------------------------------------------------
    CONFIRMATION
  ------------------------------------------------------- */

  lines.push("");

  if (bookingType === "table" || bookingType === "spot") {
    lines.push("🪑 *Please confirm the reservation availability.*");
  } else if (bookingType === "appointment") {
    lines.push("💆 *Please confirm the appointment availability.*");
  } else if (bookingType === "room" || bookingType === "reservation" || isStay) {
    lines.push("🏨 *Please confirm the room availability for the selected dates.*");
  } else {
    lines.push("📅 *Please confirm the booking.*");
  }

  lines.push("");

  lines.push("✨ *Thank you!*");

  const message = lines.join("\n");

  return message;
}
