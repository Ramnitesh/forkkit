/*
 * What is written once a booking is saved: the audit event and the business and
 * customer notifications. Used by POST /api/booking.
 */
import { logOrderEvent } from "@/lib/orders/order-events";
import { createCustomerNotification, createNotification } from "@/lib/messaging/notifications";
import { formatStaySummary } from "@/lib/bookings/stay-details";
import { formatDateTime } from "@/lib/utils";

export async function announceBooking(db, {
  tenant,
  bookingId,
  bookingType,
  scheduledAt,
  isStay,
  checkOutDate,
  stayNights,
  stayDetails,
  bookingCustomerId,
  bookingRecord,
  bookingItems,
  normalizedCustomer,
  selectedResources,
  validatedResourceId,
  validatedResourceIds,
  validatedResourceQuantities,
  validatedStaffId,
  notes,
  occasion,
  total,
  payable,
  walletApplied,
}) {
  /* -------------------------------------------------------
    AUDIT TRAIL - online booking created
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
      checkOut: checkOutDate || null,
      nights: stayNights,
      customerId: bookingCustomerId || null,
      resourceId: validatedResourceId || null,
      resourceIds: validatedResourceIds,
      resourceQuantities: validatedResourceQuantities,
      bookingId: bookingRecord.id,
      stay: stayDetails,
      assignedStaffId: validatedStaffId || null,
      total,
      payable,
    },
  });

  const [staffNameRows] = await Promise.all([
    validatedStaffId
      ? db.query(
          `
            SELECT name
              FROM users
             WHERE id = $1 AND "tenantId" = $2 AND "isActive" = true
             LIMIT 1
          `,
          [validatedStaffId, tenant.id],
        )
      : Promise.resolve({ rows: [] }),
  ]);
  const selectedResourceName = selectedResources.length
    ? selectedResources.map((resource) => resource.name).join(", ")
    : null;
  const selectedStaffName = staffNameRows.rows[0]?.name || null;
  const staySummary = stayDetails
    ? formatStaySummary(stayDetails, { includeTimes: true })
    : null;
  const customerName = normalizedCustomer?.name || "Walk-in";
  const bookingTypeLabels = {
    table: "Table reservation",
    spot: "Spot reservation",
    appointment: "Appointment",
    delivery: "Scheduled delivery",
    room: "Room booking",
    reservation: "Reservation",
  };
  const bookingTypeLabel =
    bookingTypeLabels[bookingType] || "Booking";
  const bookingRef = bookingId.slice(0, 8).toUpperCase();
  const notificationItems = (bookingItems || []).map((item) => ({
    qty: Number(item.qty) || 1,
    name: String(item.name || "Service"),
    variantLabel: item.variantLabel || null,
    duration: item.duration || null,
    addons: Array.isArray(item.addons)
      ? item.addons.map((addon) => ({
          name: String(addon.name || ""),
          price: Number(addon.price) || 0,
        }))
      : [],
    price: Number(item.unitPrice ?? item.price) || 0,
  }));
  const bookingSummary = [
    `#${bookingRef}`,
    bookingTypeLabel,
    notificationItems.map((item) => item.name).filter(Boolean).join(", "),
    scheduledAt ? formatDateTime(scheduledAt) : null,
    staySummary || null,
    selectedResourceName ? `Space ${selectedResourceName}` : null,
    selectedStaffName ? `Team member ${selectedStaffName}` : null,
    normalizedCustomer.tableNumber
      ? `Table ${normalizedCustomer.tableNumber}`
      : null,
    `₹${Number(payable).toFixed(0)}`,
  ]
    .filter(Boolean)
    .join(" · ");
  // Only storefront bookings linked to a customer produce an owner alert.
  if (bookingCustomerId) {
    await createNotification(tenant.id, {
      type: "booking",
      orderId: bookingId,
      title: `${customerName} · ${notificationItems[0]?.name || bookingTypeLabel} · New booking #${bookingRef}`,
      body: [
        bookingTypeLabel,
        notificationItems
          .map((item) => {
            const choices = [
              item.name,
              item.variantLabel,
              item.addons.map((addon) => addon.name).filter(Boolean).join(", "),
            ].filter(Boolean);
            return choices.join(" · ");
          })
          .filter(Boolean)
          .join("; "),
        scheduledAt ? formatDateTime(scheduledAt) : null,
        staySummary || null,
        `Space: ${selectedResourceName || "Any"}`,
        `Team member: ${selectedStaffName || "Any"}`,
        normalizedCustomer.tableNumber
          ? `Table: ${normalizedCustomer.tableNumber}`
          : null,
        notes ? `Note: ${String(notes).trim()}` : null,
        `Total ₹${Number(payable).toFixed(0)}`,
      ]
        .filter(Boolean)
        .join(" · "),
      link: `/business/orders?view=pos&orderId=${bookingId}`,
      meta: {
        customer: customerName,
        phone: normalizedCustomer.phone || null,
        address: normalizedCustomer.address || null,
        space: selectedResourceName || "Any",
        teamMember: selectedStaffName || "Any",
        mode: "booking",
        bookingType: bookingTypeLabel,
        bookingRef,
        bookingId: bookingRecord.id,
        checkOut: isStay ? checkOutDate : null,
        nights: isStay ? stayNights : null,
        guests: normalizedCustomer.guests,
        stay: stayDetails,
        resourceIds: validatedResourceIds,
        resourceQuantities: validatedResourceQuantities,
        tableNumber: normalizedCustomer.tableNumber || null,
        occasion: occasion || null,
        notes: notes ? String(notes).trim() : null,
        total: payable,
        when: scheduledAt ? formatDateTime(scheduledAt) : bookingType,
        items: notificationItems.slice(0, 8),
        itemsCount: notificationItems.length,
      },
    });
  }

  if (bookingCustomerId) {
    await createCustomerNotification(tenant.id, bookingCustomerId, {
      orderId: bookingId,
      type: "booking",
      title: "Booking requested",
      body: bookingSummary,
      link: `/account/order/${bookingId}`,
    });

    if (walletApplied > 0) {
      await createCustomerNotification(tenant.id, bookingCustomerId, {
        orderId: bookingId,
        type: "payment",
        title: "Wallet payment applied",
        body: `₹${walletApplied.toFixed(0)} applied to your booking.`,
        link: `/account/order/${bookingId}`,
      });
    }
  }

  return { selectedResourceName, selectedStaffName };
}
