import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "@/lib/mongodb";
import { formatDateTime } from "@/lib/utils";
import { supportsBookings } from "@/lib/business-capabilities";

import { json, err, jsonValue } from "@/api/_lib/helpers";
import { verifyToken } from "@/lib/auth";
import { ensureCustomerRecord } from "@/lib/customers";
import {
  computeScopedMembershipDiscount,
  recordMembershipUsage,
} from "@/lib/membership";
import { getTenantEnabledModules } from "@/lib/wallet";
import { logOrderEvent } from "@/lib/order-events";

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
    resourceId,
    staffId,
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

  /*
   * scheduledAt is stored as naive-local text ("YYYY-MM-DDTHH:mm:ss").
   * Compare against the same shape — UTC ISO strings would shift the
   * window by the server's timezone offset and silently miss overlaps.
   */
  const naiveLocal = (date) =>
    [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-") +
    "T" +
    [
      String(date.getHours()).padStart(2, "0"),
      String(date.getMinutes()).padStart(2, "0"),
      String(date.getSeconds()).padStart(2, "0"),
    ].join(":");

  const windowStart = naiveLocal(slotStart);

  const windowEnd = naiveLocal(slotEnd);

  /*
   * Resource-aware availability.
   *
   * A specific resource: only that resource's bookings block the slot.
   * No resource chosen: the slot is blocked only when EVERY active
   * resource is already booked (guests without a preference can still
   * get in while any table/room is free).
   */
  /*
   * Optional staff preference: the customer can request a specific
   * team member. Must be an active user of this tenant (or null).
   */
  let validatedStaffId = null;

  if (staffId) {
    const { rows: staffRows } = await db.query(
      `
        SELECT id FROM users
        WHERE id = $1 AND "tenantId" = $2 AND "isActive" = true
        LIMIT 1
      `,
      [String(staffId), tenant.id],
    );

    if (!staffRows.length) {
      return err("Selected staff member is not available", 400);
    }

    validatedStaffId = staffRows[0].id;
  }

  let validatedResourceId = null;

  if (resourceId) {
    const { rows: resourceRows } = await db.query(
      `
        SELECT id FROM resources
        WHERE id = $1
          AND "tenantId" = $2
          AND "isActive" = true
        LIMIT 1
      `,
      [resourceId, tenant.id],
    );

    if (!resourceRows.length) {
      return err("Selected resource is not available", 400);
    }

    validatedResourceId = resourceRows[0].id;
  }

  let overlappingBookings;

  if (validatedResourceId) {
    const { rows } = await db.query(
      `
        SELECT id
        FROM orders
        WHERE "tenantId" = $1
          AND mode = 'booking'
          AND "resourceId" = $2
          AND "scheduledAt" >= $3
          AND "scheduledAt" < $4
        LIMIT 1
      `,
      [tenant.id, validatedResourceId, windowStart, windowEnd],
    );

    overlappingBookings = rows;
  } else {
    const { rows: resourceCountRows } = await db.query(
      `
        SELECT COUNT(*)::int AS count
        FROM resources
        WHERE "tenantId" = $1 AND "isActive" = true
      `,
      [tenant.id],
    );

    const resourceCount = Number(resourceCountRows[0]?.count || 0);

    if (resourceCount === 0) {
      const { rows } = await db.query(
        `
          SELECT id
          FROM orders
          WHERE "tenantId" = $1
            AND mode = 'booking'
            AND "scheduledAt" >= $2
            AND "scheduledAt" < $3
          LIMIT 1
        `,
        [tenant.id, windowStart, windowEnd],
      );

      overlappingBookings = rows;
    } else {
      /*
       * Slot is full only when every active resource is booked.
       */
      const { rows } = await db.query(
        `
          SELECT 1
          WHERE (
            SELECT COUNT(*)::int
            FROM resources
            WHERE "tenantId" = $1 AND "isActive" = true
          )
          <= (
            SELECT COUNT(DISTINCT o."resourceId")
            FROM orders o
            WHERE o."tenantId" = $1
              AND o.mode = 'booking'
              AND o."resourceId" IS NOT NULL
              AND o.status NOT IN ('cancelled')
              AND o."scheduledAt" >= $2
              AND o."scheduledAt" < $3
          )
        `,
        [tenant.id, windowStart, windowEnd],
      );

      overlappingBookings = rows;
    }
  }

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
    CUSTOMER CAPTURE + MEMBERSHIP DISCOUNT

    Bookings feed the customer directory too, and members get their
    plan discount on the service price.
  ------------------------------------------------------- */

  const bookingCustomerId = await ensureCustomerRecord({
    tenantId: tenant.id,
    phone: customer.phone,
    name: customer.name || null,
    email: customer.email || null,
    source: "booking",
  });

  let membershipDiscount = 0;

  let membershipPlanId = null;

  let membershipRunId = null;

  let payable = total;

  if (bookingCustomerId && total > 0) {
    const modules = await getTenantEnabledModules(tenant.id);

    if (modules.includes("membership")) {
      /*
       * Scope-aware: the plan's applicable products/categories decide
       * whether THIS service is discounted, and usage limits are
       * enforced before the booking is accepted.
       */
      const result = await computeScopedMembershipDiscount({
        tenantId: tenant.id,
        customerId: bookingCustomerId,
        items: service
          ? [
              {
                productId: service.id || "",
                name: service.name || "",
                qty: 1,
                unitPrice: Number(service.price || service.unitPrice || 0),
              },
            ]
          : [],
      });

      if (result.membership && result.discount > 0) {
        membershipDiscount = result.discount;

        membershipPlanId = result.membership.planId;

        membershipRunId = result.membershipId;

        payable = Math.max(0, total - membershipDiscount);
      }
    }
  }

  /* -------------------------------------------------------
    CREATE BOOKING
  ------------------------------------------------------- */

  await db.query(
    `
     INSERT INTO orders (
       id,
       "tenantId",
       "tenantSlug",
       "customerId",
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
       "resourceId",
       "assignedStaffId",
       "membershipDiscount",
       "membershipPlanId",
       "membershipId",
       "createdAt"
     )
     VALUES (
       $1,$2,$3,$4,$5,$6,$7,$8,
       $9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21
     )
   `,
    [
      bookingId,
      tenant.id,
      tenantSlug,
      bookingCustomerId,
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
      payable,

      "pending",

      validatedResourceId,

      validatedStaffId,

      membershipDiscount,

      membershipPlanId,

      membershipRunId,

      new Date().toISOString(),
    ],
  );

  /*
   * Record the benefit against THIS customer's membership run.
   */
  if (membershipRunId && membershipDiscount > 0) {
    try {
      await recordMembershipUsage({
        tenantId: tenant.id,
        membershipId: membershipRunId,
        customerId: bookingCustomerId,
        planId: membershipPlanId,
        orderId: bookingId,
        type: "booking",
        itemsUsed: service
          ? [
              {
                productId: String(service.id || ""),
                name: String(service.name || ""),
                qty: 1,
                amount: total,
              },
            ]
          : [],
        discountAmount: membershipDiscount,
        walletUsed: 0,
        totalAmount: total,
      });
    } catch (usageError) {
      console.error("Membership usage record failed:", usageError);
    }
  }

  /* -------------------------------------------------------
    AUDIT TRAIL — online booking created
  ------------------------------------------------------- */

  await logOrderEvent({
    tenantId: tenant.id,
    orderId: bookingId,
    eventType: "created",
    summary: `Online booking created (${bookingType})`,
    detail: {
      mode: "booking",
      bookingType,
      scheduledAt: scheduledAt || null,
      customerId: bookingCustomerId || null,
      resourceId: validatedResourceId || null,
      assignedStaffId: validatedStaffId || null,
      total,
      payable,
    },
  });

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
    STAFF
  ------------------------------------------------------- */

  if (validatedStaffId) {
    const { rows: staffNameRows } = await db.query(
      `
        SELECT name FROM users WHERE id = $1 LIMIT 1
      `,
      [validatedStaffId],
    );

    if (staffNameRows[0]?.name) {
      lines.push(`👤 *Requested Staff:* ${staffNameRows[0].name}`);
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

      lines.push(`💰 *Payable: ₹${payable.toLocaleString("en-IN")}*`);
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

    membershipDiscount,

    payable,

    booking: true,
  });
}