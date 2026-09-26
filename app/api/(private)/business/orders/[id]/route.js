import { getDb, ensureSchema } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import {
  getLoyaltySettings,
  computePointsEarned,
  adjustCustomerPoints,
  applyWalletTransaction,
  syncCustomerMembershipTier,
  tenantHasWallet,
} from "@/lib/wallet";
import {
  createInvoiceForOrder,
  cancelInvoiceForOrder,
} from "@/lib/invoices";
import {
  deductStockForOrder,
  restoreStockForOrder,
} from "@/lib/inventory";
import {
  recordMembershipUsage,
  reverseMembershipUsage,
} from "@/lib/membership";
import { validateOutletForWrite } from "@/lib/outlets";
import { ensureCustomerRecord } from "@/lib/customers";
import { logOrderEvent } from "@/lib/order-events";

const ORDER_PROJECTION = `
  SELECT
    id,
    "tenantId",
    "tenantSlug",
    "outletId",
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
    "paymentType",
    "paymentAmount",
    "paymentStatus",
    "walletApplied",
    "pointsRedeemed",
    "pointsEarned",
    "assignedStaffId",
    "membershipApplied",
    "membershipItems",
    "membershipEligibleAmount",
    "membershipDiscount",
    "membershipPlanId",
    "membershipId",
    "createdAt"
  FROM orders
`;

/**
 * PATCH /api/business/orders/:id — tenant edits an order/booking
 * (items & prices, status, payment type / amount / status).
 */
export async function PATCH(request, { params }) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requirePermission(request, "orders", "edit");

  if (error) return error;

  const { id: orderId } = await params;

  if (!orderId) {
    return err("Order id is required", 400);
  }

  const body = await request.json();

  /* -------------------------------------------------------
     BEFORE SNAPSHOT

     Fetched once up front so change-detection for the audit
     trail and the status-transition side effects below both
     read the same pre-update values.
  ------------------------------------------------------- */

  const { rows: beforeSnapshotRows } = await db.query(
    `
      SELECT
        status,
        mode,
        "customerId",
        customer,
        total,
        items,
        subtotal,
        "walletApplied",
        "pointsRedeemed",
        "pointsEarned",
        "membershipId",
        "membershipPlanId",
        "membershipDiscount",
        "refundProcessed",
        "paymentType",
        "paymentAmount",
        "paymentStatus",
        "scheduledAt",
        "assignedStaffId",
        notes,
        "outletId"
      FROM orders
      WHERE id = $1 AND "tenantId" = $2
      LIMIT 1
    `,
    [orderId, user.tenantId],
  );

  const beforeSnapshot = beforeSnapshotRows[0];

  if (!beforeSnapshot) {
    return err("Order not found", 404);
  }

  const setParts = [];
  const values = [];
  let index = 1;

  /*
   * Audit-trail events accumulated while building the update, flushed
   * after the write succeeds (see EVENT LOGGING below).
   */
  const events = [];

  /* -------------------------------------------------------
     ITEMS + PRICES (recompute subtotal/total server-side)
  ------------------------------------------------------- */

  if (Array.isArray(body.items)) {
    const normalizedItems = body.items.map((item) => ({
      ...item,
      name: String(item.name || "").trim(),
      qty: Math.max(1, Math.floor(Number(item.qty || 1))),
      unitPrice: Math.max(0, Number(item.unitPrice || 0)),
    }));

    const subtotal = normalizedItems.reduce(
      (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 1),
      0,
    );

    // Keep the current delivery fee so the total stays consistent.
    const { rows: current } = await db.query(
      `
        SELECT "deliveryFee", "membershipDiscount", "tenantId"
        FROM orders
        WHERE id=$1 AND "tenantId"=$2
        LIMIT 1
      `,
      [orderId, user.tenantId],
    );

    if (!current[0]) {
      return err("Order not found", 404);
    }

    const deliveryFee = Number(current[0].deliveryFee || 0);

    /*
     * The stored total always excludes the membership discount
     * (checkout/booking/POS persist total = subtotal + deliveryFee −
     * membershipDiscount), so an items edit must re-apply it here —
     * otherwise "Amount to be paid" would inflate back to the full
     * price while the discount row still shows.
     */
    const membershipDiscount = Number(current[0].membershipDiscount || 0);

    const total = Math.max(0, subtotal + deliveryFee - membershipDiscount);

    setParts.push(`"items"=$${index++}::jsonb`);
    values.push(JSON.stringify(normalizedItems));

    setParts.push(`"subtotal"=$${index++}`);
    values.push(subtotal);

    setParts.push(`"total"=$${index++}`);
    values.push(total);

    const beforeItems = Array.isArray(beforeSnapshot.items) ? beforeSnapshot.items : [];

    const itemsChanged =
      normalizedItems.length !== beforeItems.length ||
      normalizedItems.some((item, i) => {
        const prev = beforeItems[i];

        return (
          !prev ||
          (prev.name || "") !== (item.name || "") ||
          Number(prev.qty || 0) !== Number(item.qty || 0) ||
          Number(prev.unitPrice || 0) !== Number(item.unitPrice || 0)
        );
      });

    if (itemsChanged) {
      events.push({
        eventType: "items_changed",
        summary: `Items updated (${normalizedItems.length} line item${normalizedItems.length === 1 ? "" : "s"})`,
        detail: {
          beforeCount: beforeItems.length,
          afterCount: normalizedItems.length,
          subtotal,
          total,
        },
      });
    }
  }

  /* -------------------------------------------------------
     CUSTOMER (name & mobile number)
  ------------------------------------------------------- */

  if (body.customer !== undefined) {
    const { rows: currentCustomer } = await db.query(
      `
        SELECT customer
        FROM orders
        WHERE id=$1 AND "tenantId"=$2
        LIMIT 1
      `,
      [orderId, user.tenantId],
    );

    if (!currentCustomer[0]) {
      return err("Order not found", 404);
    }

    const existing = currentCustomer[0].customer || {};
    const raw = body.customer || {};

    const gets = (key, fallback) => {
      const value = raw[key];

      return value === undefined ? fallback : value;
    };

    const customer = {
      name: String(gets("name", existing.name || "") || "").trim(),
      phone: String(gets("phone", existing.phone || "") || "").trim(),
      address: gets("address", existing.address || "") || "",
      tableNumber: gets("tableNumber", existing.tableNumber || "") || "",
      googleMapsUrl: gets("googleMapsUrl", existing.googleMapsUrl || "") || "",
      guests:
        gets("guests", existing.guests) === null ||
        gets("guests", existing.guests) === undefined
          ? existing.guests ?? null
          : Number(gets("guests", existing.guests)),
    };

    if (!customer.name && !customer.phone) {
      return err("Customer name or phone is required", 400);
    }

    setParts.push(`"customer"=$${index++}::jsonb`);
    values.push(JSON.stringify(customer));

    /*
     * Re-link the customer account when the phone changes so the
     * activity history stays attached to the right directory entry.
     */
    if (customer.phone && customer.phone !== (existing.phone || "")) {
      const linkedId = await ensureCustomerRecord({
        tenantId: user.tenantId,
        phone: customer.phone,
        name: customer.name,
        source: "walkin",
      });

      if (linkedId && linkedId !== beforeSnapshot.customerId) {
        setParts.push(`"customerId"=$${index++}`);
        values.push(linkedId);
      }
    }

    const customerChanged =
      customer.name !== (beforeSnapshot.customer?.name || "") ||
      customer.phone !== (beforeSnapshot.customer?.phone || "");

    if (customerChanged) {
      events.push({
        eventType: "customer_changed",
        summary: `Customer updated to ${customer.name}${customer.phone ? ` (${customer.phone})` : ""}`,
        detail: {
          before: beforeSnapshot.customer?.name || null,
          after: customer.name,
        },
      });
    }
  }

  /* -------------------------------------------------------
     SCHEDULED TIME
  ------------------------------------------------------- */

  if (body.scheduledAt !== undefined) {
    const scheduledAt =
      body.scheduledAt === null || String(body.scheduledAt).trim() === ""
        ? null
        : String(body.scheduledAt).trim();

    if (scheduledAt && Number.isNaN(new Date(scheduledAt).getTime())) {
      return err("Invalid scheduled time", 400);
    }

    setParts.push(`"scheduledAt"=$${index++}`);
    values.push(scheduledAt);

    if (scheduledAt !== beforeSnapshot.scheduledAt) {
      events.push({
        eventType: "rescheduled",
        summary: scheduledAt
          ? `Rescheduled to ${String(scheduledAt).replace("T", " ").slice(0, 16)}`
          : "Schedule removed",
        detail: {
          before: beforeSnapshot.scheduledAt || null,
          after: scheduledAt,
        },
      });
    }
  }

  /* -------------------------------------------------------
     STATUS
  ------------------------------------------------------- */

  const ALLOWED_STATUSES = [
    "pending",
    "confirmed",
    "preparing",
    "ready",
    "completed",
    "cancelled",
  ];

  if (body.status !== undefined) {
    const status = String(body.status || "").trim().toLowerCase();

    if (!ALLOWED_STATUSES.includes(status)) {
      return err("Invalid status", 400);
    }

    setParts.push(`"status"=$${index++}`);
    values.push(status);

    if (status !== String(beforeSnapshot.status || "").toLowerCase()) {
      events.push({
        eventType: "status_changed",
        summary: `Status changed to ${status}`,
        detail: {
          before: beforeSnapshot.status || null,
          after: status,
        },
      });
    }
  }

  /* -------------------------------------------------------
     PAYMENT
  ------------------------------------------------------- */

  const paymentChanged_fields = [];

  if (body.paymentType !== undefined) {
    const nextType = String(body.paymentType || "").trim();

    if (nextType !== (beforeSnapshot.paymentType || "")) {
      paymentChanged_fields.push("type");
    }

    setParts.push(`"paymentType"=$${index++}`);
    values.push(nextType);
  }

  if (body.paymentAmount !== undefined) {
    const amount = Number(body.paymentAmount);

    if (Number.isNaN(amount) || amount < 0) {
      return err("Invalid payment amount", 400);
    }

    if (amount !== Number(beforeSnapshot.paymentAmount || 0)) {
      paymentChanged_fields.push("amount");
    }

    setParts.push(`"paymentAmount"=$${index++}`);
    values.push(amount);
  }

  if (body.paymentStatus !== undefined) {
    const paymentStatus = String(body.paymentStatus || "unpaid")
      .trim()
      .toLowerCase();

    if (!["unpaid", "pending", "paid"].includes(paymentStatus)) {
      return err("Invalid payment status", 400);
    }

    if (paymentStatus !== String(beforeSnapshot.paymentStatus || "unpaid")) {
      paymentChanged_fields.push("status");
    }

    setParts.push(`"paymentStatus"=$${index++}`);
    values.push(paymentStatus);
  }

  if (paymentChanged_fields.length) {
    events.push({
      eventType: "payment_changed",
      summary: `Payment updated (${paymentChanged_fields.join(", ")})`,
      detail: {
        paymentType: body.paymentType,
        paymentAmount: body.paymentAmount,
        paymentStatus: body.paymentStatus,
        before: {
          paymentType: beforeSnapshot.paymentType || "",
          paymentAmount: Number(beforeSnapshot.paymentAmount || 0),
          paymentStatus: beforeSnapshot.paymentStatus || "unpaid",
        },
      },
    });
  }

  /* -------------------------------------------------------
     ASSIGNED STAFF
  ------------------------------------------------------- */

  if (body.assignedStaffId !== undefined) {
    const staffId = body.assignedStaffId
      ? String(body.assignedStaffId)
      : null;

    if (!["owner", "manager", "super_admin"].includes(user.role)) {
      return err("Only the owner or a manager can assign staff", 403);
    }

    if (staffId) {
      const { rows: staffRow } = await db.query(
        `
          SELECT id, name FROM users
          WHERE id = $1
            AND "tenantId" = $2
            AND role IN ('staff', 'manager')
            AND "isActive" = true
          LIMIT 1
        `,
        [staffId, user.tenantId],
      );

      if (!staffRow.length) {
        return err("Staff member not found", 400);
      }
    }

    setParts.push(`"assignedStaffId"=$${index++}`);
    values.push(staffId);

    if (staffId !== beforeSnapshot.assignedStaffId) {
      events.push({
        eventType: "staff_changed",
        summary: staffId ? "Staff member assigned" : "Staff assignment removed",
        detail: {
          before: beforeSnapshot.assignedStaffId || null,
          after: staffId,
        },
      });
    }
  }

  /* -------------------------------------------------------
     OUTLET re-assignment (optional)
  ------------------------------------------------------- */

  if (body.outletId !== undefined) {
    const outletCheck = await validateOutletForWrite(
      user.tenantId,
      body.outletId,
    );

    if (!outletCheck.ok) {
      return err(outletCheck.error, 400);
    }

    const nextOutletId = outletCheck.outlet ? outletCheck.outlet.id : null;

    setParts.push(`"outletId"=$${index++}`);
    values.push(nextOutletId);

    if (nextOutletId !== beforeSnapshot.outletId) {
      events.push({
        eventType: "outlet_changed",
        summary: nextOutletId ? "Assigned to a different outlet" : "Outlet removed",
        detail: {
          before: beforeSnapshot.outletId || null,
          after: nextOutletId,
        },
      });
    }
  }

  if (!setParts.length) {
    return err("Nothing to update", 400);
  }

  /*
   * membershipId from the up-front snapshot so a cancellation can
   * reverse the recorded benefit.
   */
  const before = beforeSnapshot;

  const membershipRunId = before.membershipId || null;

  const { rows: updated } = await db.query(
    `
      UPDATE orders
      SET ${setParts.join(", ")}
      WHERE id=$${index}
      AND "tenantId"=$${index + 1}
      RETURNING id
    `,
    [...values, orderId, user.tenantId],
  );

  if (!updated[0]) {
    return err("Order not found", 404);
  }

  /* =========================================================
     WALLET / LOYALTY SIDE EFFECTS ON STATUS TRANSITIONS
  ========================================================= */

  const prevStatus = before.status;

  const nextStatus = body.status;

  const statusChanged =
    body.status !== undefined &&
    String(body.status).toLowerCase() !== String(prevStatus).toLowerCase();

  if (statusChanged) {
    const normalizedNext = String(nextStatus).toLowerCase();

    const isTerminalNow = ["completed", "cancelled"].includes(normalizedNext);

    const wasTerminal = ["completed", "cancelled"].includes(
      String(prevStatus).toLowerCase(),
    );

    /*
     * Only act on transitions INTO a terminal state, and only once —
     * reopening a terminal order does not re-trigger effects.
     */
    if (isTerminalNow && !wasTerminal) {
      const customerId = before.customerId;

      const hasWallet = customerId ? await tenantHasWallet(user.tenantId) : false;

      if (normalizedNext === "completed" && customerId && hasWallet) {
        /*
         * Award loyalty points (rate = points per ₹100 of total).
         */
        const loyalty = await getLoyaltySettings(user.tenantId);

        const earned = computePointsEarned(before.total, loyalty.pointsRate);

        if (earned > 0) {
          const result = await adjustCustomerPoints(
            user.tenantId,
            customerId,
            earned,
          );

          if (result.ok) {
            await db.query(
              `
                UPDATE orders
                SET "pointsEarned" = $1
                WHERE id = $2
              `,
              [earned, orderId],
            );
          }
        }

        /*
         * Lifetime spend grows by the full order total.
         */
        await db.query(
          `
            UPDATE customers
            SET "lifetimeSpend" = "lifetimeSpend" + $1
            WHERE id = $2 AND "tenantId" = $3
          `,
          [Number(before.total || 0), customerId, user.tenantId],
        );

        await syncCustomerMembershipTier(user.tenantId, customerId);
      }
    }

    /*
     * INVOICES — tracked separately from wallet refunds.
     *
     * Completed → issue (idempotent; re-activates a previously
     * cancelled invoice if the order was re-completed).
     * Cancelled → mark the invoice cancelled (runs on ANY entry into
     * cancelled, including completed → cancelled, since a cancelled
     * order must not keep a live invoice).
     */
    if (normalizedNext === "completed") {
      /*
       * MEMBERSHIP — consume the member's balance on completion, not
       * at creation. The discount amount was computed and stored on the
       * order at creation (membershipDiscount / membershipId); the
       * balance is deducted here so a pending order never eats into it.
       *
       * Runs on ANY entry into completed (including re-completion of
       * a cancelled order, where the earlier usage was reversed).
       * Idempotent: a usage row already recorded for this orderId
       * (e.g. created before deferral, or a PATCH race) is skipped.
       * Best-effort — never blocks completion.
       */
      if (before.membershipId && Number(before.membershipDiscount || 0) > 0) {
        try {
          const { rows: existingUsageRows } = await db.query(
            `
              SELECT id
              FROM membership_usages
              WHERE "tenantId" = $1 AND "orderId" = $2
              LIMIT 1
            `,
            [user.tenantId, orderId],
          );

          if (!existingUsageRows[0]) {
            await recordMembershipUsage({
              tenantId: user.tenantId,
              membershipId: before.membershipId,
              customerId: before.customerId,
              planId: before.membershipPlanId || null,
              orderId,
              type: before.mode === "booking" ? "booking" : "order",
              itemsUsed: (Array.isArray(before.items) ? before.items : []).map(
                (item) => ({
                  productId: String(item.productId || item.id || ""),
                  name: item.name || "",
                  qty: item.qty || 1,
                  amount:
                    Number(item.unitPrice || 0) * (Number(item.qty) || 1),
                }),
              ),
              discountAmount: Number(before.membershipDiscount || 0),
              walletUsed: Number(before.walletApplied || 0),
              totalAmount: Number(before.total || 0),
            });
          }
        } catch (membershipError) {
          console.error(
            "Membership usage recording failed on completion:",
            membershipError,
          );
        }
      }

      try {
        await createInvoiceForOrder(user.tenantId, orderId);
      } catch (invoiceError) {
        console.error("Invoice creation failed:", invoiceError);
      }

      /*
       * INVENTORY — deduct stock for order items linked to an
       * inventory item (best-effort; never blocks completion).
       */
      try {
        await deductStockForOrder(user.tenantId, orderId, before.items);
      } catch (stockError) {
        console.error("Stock deduction failed:", stockError);
      }
    }

    if (normalizedNext === "cancelled") {
      try {
        await cancelInvoiceForOrder(user.tenantId, orderId);
      } catch (invoiceError) {
        console.error("Invoice cancellation failed:", invoiceError);
      }

      /*
       * INVENTORY — put 'sale' stock back when a completed order is
       * cancelled (idempotent; safe on any cancel transition).
       */
      try {
        await restoreStockForOrder(user.tenantId, orderId);
      } catch (stockError) {
        console.error("Stock restore failed:", stockError);
      }

      /*
       * REFUNDS / REVERSALS — reverse the membership usage, credit the
       * wallet, and restore/re-claw points. Runs on ANY entry into
       * cancelled, INCLUDING completed → cancelled (the membership
       * balance was consumed at completion and the wallet at creation,
       * so both must be given back here).
       *
       * Guarded by the "refundProcessed" flag so toggling in and out of
       * cancelled never double-refunds. Best-effort — never blocks the
       * status change.
       */
      if (!before.refundProcessed) {
        try {
          if (membershipRunId) {
            await reverseMembershipUsage(user.tenantId, orderId);
          }

          const cancelCustomerId = before.customerId;

          const cancelHasWallet = cancelCustomerId
            ? await tenantHasWallet(user.tenantId)
            : false;

          const walletPaid = Number(before.walletApplied || 0);

          if (walletPaid > 0 && cancelHasWallet) {
            await applyWalletTransaction({
              tenantId: user.tenantId,
              customerId: cancelCustomerId,
              type: "credit",
              amount: walletPaid,
              reason: "Refund — order cancelled",
              orderId,
              createdBy: user.userId || null,
            });
          }

          if (Number(before.pointsRedeemed || 0) > 0 && cancelHasWallet) {
            await adjustCustomerPoints(
              user.tenantId,
              cancelCustomerId,
              Number(before.pointsRedeemed),
            );
          }

          if (Number(before.pointsEarned || 0) > 0 && cancelHasWallet) {
            await adjustCustomerPoints(
              user.tenantId,
              cancelCustomerId,
              -Number(before.pointsEarned),
            );
          }

          await db.query(
            `
              UPDATE orders
              SET "refundProcessed" = true
              WHERE id = $1
            `,
            [orderId],
          );
        } catch (refundError) {
          console.error("Order cancel refund effects failed:", refundError);
        }
      }
    }
  }

  const { rows: orderRows } = await db.query(
    `
      ${ORDER_PROJECTION}
      WHERE id=$1 AND "tenantId"=$2
    `,
    [orderId, user.tenantId],
  );

  /* =========================================================
     AUDIT TRAIL — flush accumulated events (best-effort)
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

  return json({
    success: true,
    order: orderRows[0] || null,
  });
}