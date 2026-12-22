/*
 * The timeline entries and notifications that follow a saved edit.
 */
import { logOrderEvent } from "@/lib/orders/order-events";
import { createCustomerNotification, createNotification } from "@/lib/messaging/notifications";
import { isBookingMode } from "@/lib/auth/record-access";
import { getOrderStatusLabel } from "@/lib/orders/order-status";

export async function announceEdit({ user, orderId, before, updatedOrder, statusChanged, draft }) {
  const { events } = draft;

  /* =========================================================
     AUDIT TRAIL - flush accumulated events (best-effort)
  ========================================================= */

  for (const event of events) {
    await logOrderEvent({
      tenantId: user.tenantId,
      orderId,
      eventType: event.eventType,
      summary: event.summary,
      detail: event.detail,
      user,
    });
  }

  /*
   * Record a payment only when the collected amount actually increases.
   * Customer cancellations are announced by the customer-owned endpoint;
   * routine staff status changes do not generate alerts.
   */

  const paidDelta =
    Number(updatedOrder?.paymentAmount || 0) -
    Number(before?.paymentAmount || 0);

  if (paidDelta > 0.005 && updatedOrder) {
    const ref = updatedOrder.token || orderId.slice(0, 8).toUpperCase();

    await createNotification(user.tenantId, {
      type: "payment",
      orderId,
      /* The person who collected it is not alerted about it. */
      actorUserId: user.userId,
      title: `${
        updatedOrder.customer?.name || "Walk-in"
      } · ₹${paidDelta.toFixed(0)} collected on order #${ref}`,
      body: `₹${Number(updatedOrder.total || 0).toFixed(0)} bill`,
      link: `/business/orders?view=pos&orderId=${orderId}`,
      meta: {
        customer: updatedOrder.customer?.name || "Walk-in",
        orderRef: ref,
        amount: paidDelta,
        total: Number(updatedOrder.total || 0),
      },
    });
  }

  if (updatedOrder?.customerId) {
    const customerLink = `/account/order/${orderId}`;
    const recordName = isBookingMode(updatedOrder.mode) ? "Booking" : "Order";
    const orderRef = updatedOrder.token || orderId.slice(0, 8).toUpperCase();

    if (statusChanged) {
      const nextLabel = getOrderStatusLabel(updatedOrder.status);

      await createCustomerNotification(user.tenantId, updatedOrder.customerId, {
        orderId,
        type: updatedOrder.status === "cancelled" ? "cancellation" : "order",
        title: `${recordName} ${nextLabel.toLowerCase()}`,
        body: `${recordName} #${orderRef} is now ${nextLabel}.`,
        link: customerLink,
      });
    }

    if (
      updatedOrder.trackingNote &&
      updatedOrder.trackingNote !== (before?.trackingNote || null)
    ) {
      await createCustomerNotification(user.tenantId, updatedOrder.customerId, {
        orderId,
        type: "order",
        title: "Delivery tracking updated",
        body: updatedOrder.trackingNote,
        link: customerLink,
      });
    }

    if (paidDelta > 0.005) {
      await createCustomerNotification(user.tenantId, updatedOrder.customerId, {
        orderId,
        type: "payment",
        title: "Payment received",
        body: `₹${paidDelta.toFixed(0)} received for ${recordName.toLowerCase()} #${orderRef}.`,
        link: customerLink,
      });
    } else if (
      paidDelta < -0.005 &&
      String(updatedOrder.paymentStatus || "").toLowerCase() === "refunded"
    ) {
      await createCustomerNotification(user.tenantId, updatedOrder.customerId, {
        orderId,
        type: "payment",
        title: "Payment refunded",
        body: `₹${Math.abs(paidDelta).toFixed(0)} refunded for ${recordName.toLowerCase()} #${orderRef}.`,
        link: customerLink,
      });
    }
  }
}
