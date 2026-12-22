/*
 * The timeline entries and notifications that follow a saved edit.
 */
import { getDb } from "@/lib/core/mongodb";
import { assignmentRecipient } from "@/lib/orders/update/assignment-alert";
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

  /*
   * A bill handed to a different staff member alerts that person: a push to
   * their devices, and a pop-up on their dashboard. Nobody is alerted about
   * assigning to themselves, or about the owner taking a bill when it closes.
   */
  const newAssignee = assignmentRecipient({
    before,
    updatedOrder,
    actorUserId: user.userId,
    closedToOwner: draft.closedToOwner,
  });

  if (newAssignee) {
    const ref = updatedOrder.token || orderId.slice(0, 8).toUpperCase();
    const { rows: assignee } = await getDb().query(
      `SELECT name FROM users WHERE id = $1 AND "tenantId" = $2`,
      [newAssignee, user.tenantId],
    );

    await createNotification(user.tenantId, {
      type: "order",
      orderId,
      actorUserId: user.userId,
      recipientUserId: newAssignee,
      title: `Order #${ref} assigned to ${assignee[0]?.name || "a staff member"}`,
      body: `${updatedOrder.customer?.name || "Walk-in"} · ₹${Number(updatedOrder.total || 0).toFixed(0)} bill`,
      link: `/business/orders?view=pos&orderId=${orderId}`,
      meta: {
        assignedTo: newAssignee,
        customer: updatedOrder.customer?.name || "Walk-in",
        orderRef: ref,
        total: Number(updatedOrder.total || 0),
        items: (Array.isArray(updatedOrder.items) ? updatedOrder.items : [])
          .slice(0, 5)
          .map((item) => ({ name: item.name, qty: item.qty })),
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
