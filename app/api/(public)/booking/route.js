import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "@/lib/mongodb";
import { formatDateTime } from "@/lib/utils";
import { supportsBookings } from "@/lib/business-capabilities";

import { json, err, jsonValue } from "@/api/_lib/helpers";

/** POST /api/booking — reservations / appointments with WhatsApp notification. */
export async function POST(request) {
  const db = getDb();

  await ensureSchema();

  const body = await request.json();

  const {
    tenantSlug,
    customer,
    bookingType,
    scheduledAt,
    notes,
    occasion,
    service,
  } = body;

  /* -------------------------------------------------------
    GET TENANT
  ------------------------------------------------------- */

  const { rows: tenantRows } = await db.query(
    `
     SELECT
       id,
       name,
       template,
       "whatsappNumber",
       "prepTimeMins"
     FROM tenants
     WHERE slug=$1
   `,
    [tenantSlug],
  );

  const tenant = tenantRows[0];

  if (!tenant) {
    return err("tenant not found", 404);
  }

  if (!supportsBookings(tenant.template)) {
    return err("This business does not accept online bookings", 403);
  }

  if (!tenant.whatsappNumber) {
    return err("business WhatsApp number is not configured", 400);
  }

  /* -------------------------------------------------------
  CHECK BOOKING AVAILABILITY
  ------------------------------------------------------- */

  const scheduledDate = new Date(scheduledAt);

  if (Number.isNaN(scheduledDate.getTime())) {
    return err("invalid scheduledAt", 400);
  }

  /*
   * Current capacity:
   * 1 booking per slot, where the slot length follows the tenant's
   * average preparation/service time (prepTimeMins).
   */
  const slotStart = scheduledDate;
  const slotMinutes = Math.min(
    120,
    Math.max(15, Number(tenant.prepTimeMins || 15)),
  );
  const slotEnd = new Date(scheduledDate.getTime() + slotMinutes * 60 * 1000);

  const { rows: overlappingBookings } = await db.query(
    `
  SELECT id
  FROM orders
  WHERE "tenantId"=$1
    AND mode='booking'
    AND "scheduledAt" >= $2
    AND "scheduledAt" < $3
  LIMIT 1
`,
    [tenant.id, slotStart.toISOString(), slotEnd.toISOString()],
  );

  if (overlappingBookings.length > 0) {
    return err(
      "This time slot is no longer available. Please choose another time.",
      409,
    );
  }

  /* -------------------------------------------------------
    VALIDATION
  ------------------------------------------------------- */

  if (!tenantSlug || !customer?.name || !customer?.phone || !scheduledAt) {
    return err("missing required booking fields", 400);
  }

  if (!/^\d{10}$/.test(String(customer.phone))) {
    return err("invalid phone number", 400);
  }

  const allowedBookingTypes = ["table", "spot", "appointment", "delivery"];

  if (bookingType && !allowedBookingTypes.includes(bookingType)) {
    return err("invalid booking type", 400);
  }

  /* -------------------------------------------------------
    NORMALIZE CUSTOMER
  ------------------------------------------------------- */

  const normalizedCustomer = {
    name: String(customer.name).trim(),
    phone: String(customer.phone).trim(),

    /*
     * Guest count is stored in customer JSON.
     */
    guests:
      customer.guests !== undefined && customer.guests !== null
        ? Number(customer.guests)
        : null,

    address: customer.address || "",
    tableNumber: customer.tableNumber || "",
    googleMapsUrl: customer.googleMapsUrl || "",
  };

  /* -------------------------------------------------------
    VALIDATE GUEST COUNT
  ------------------------------------------------------- */

  if (
    normalizedCustomer.guests !== null &&
    (!Number.isInteger(normalizedCustomer.guests) ||
      normalizedCustomer.guests < 1)
  ) {
    return err("guest count must be at least 1", 400);
  }

  /* -------------------------------------------------------
    BOOKING ID
  ------------------------------------------------------- */

  const bookingId = uuid();

  /*
   * Store the selected service as JSON.
   *
   * Example:
   *
   * {
   *   id: "...",
   *   name: "Hair Cut",
   *   price: 500
   * }
   */
  const bookingItems = service ? [service] : [];

  /*
   * Booking does not have an order total.
   *
   * If the selected service has a price, we can still
   * store that amount for reference.
   */
  const total = service ? Number(service.price || service.unitPrice || 0) : 0;

  /* -------------------------------------------------------
    CREATE BOOKING
  ------------------------------------------------------- */

  await db.query(
    `
     INSERT INTO orders (
       id,
       "tenantId",
       "tenantSlug",
       customer,
       mode,
       "scheduledAt",
       occasion,
       "cakeMessage",
       notes,
       items,
       subtotal,
       "deliveryFee",
       total,
       status,
       "createdAt"
     )
     VALUES (
       $1,$2,$3,$4,$5,$6,$7,$8,
       $9,$10,$11,$12,$13,$14,$15
     )
   `,
    [
      bookingId,
      tenant.id,
      tenantSlug,
      jsonValue(normalizedCustomer),

      /*
       * Keep booking separate from normal checkout.
       */
      "booking",

      scheduledAt,
      occasion || null,
      null,
      notes || null,

      jsonValue(bookingItems),

      total,
      0,
      total,

      "pending",

      new Date().toISOString(),
    ],
  );

  /* -------------------------------------------------------
    WHATSAPP MESSAGE
  ------------------------------------------------------- */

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

    if (service.serviceType) {
      lines.push(`   👤 ${service.serviceType}`);
    }

    const servicePrice = Number(service.price || service.unitPrice || 0);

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
    TOTAL
  ------------------------------------------------------- */

  if (total > 0) {
    lines.push("");

    lines.push(`💰 *Service Price: ₹${total.toLocaleString("en-IN")}*`);
  }

  /* -------------------------------------------------------
    CONFIRMATION
  ------------------------------------------------------- */

  lines.push("");

  if (bookingType === "table" || bookingType === "spot") {
    lines.push("🪑 *Please confirm the reservation availability.*");
  } else if (bookingType === "appointment") {
    lines.push("💆 *Please confirm the appointment availability.*");
  } else {
    lines.push("📅 *Please confirm the booking.*");
  }

  lines.push("");

  lines.push("✨ *Thank you!*");

  const message = lines.join("\n");

  /* -------------------------------------------------------
    WHATSAPP URL
  ------------------------------------------------------- */

  const whatsappUrl =
    `https://wa.me/91${tenant.whatsappNumber}` +
    `?text=${encodeURIComponent(message)}`;

  /* -------------------------------------------------------
    RESPONSE
  ------------------------------------------------------- */

  return json({
    bookingId,

    /*
     * Keep orderId too if your frontend/common code
     * expects it.
     */
    orderId: bookingId,

    whatsappUrl,

    message,

    total,

    booking: true,
  });
}