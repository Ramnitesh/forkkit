import { getDb } from "@/lib/core/mongodb";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { deleteOrderReturningStock } from "@/lib/orders/inventory";
import { captureOrderEarnings, settleDeletedOrderEarnings } from "@/lib/business/order-delete-earnings";
import { normalizeOrderItems } from "@/lib/orders/order-items";
import {
  getStaffRecordScope,
  staffScopeAllowsRecord,
  staffScopeCanEditRecord,
} from "@/lib/auth/staff-access";
import { ORDER_PROJECTION, loadBeforeSnapshot } from "@/lib/orders/update/projection";
import {
  checkReset,
  checkSettledEdit,
  checkMembershipConsent,
  checkStaffAndOutlet,
} from "@/lib/orders/update/guards";
import { previewEdit, applyPricing } from "@/lib/orders/update/pricing";
import { applyBilling } from "@/lib/orders/update/billing";
import { resolveEffectiveCustomer, applyCustomer } from "@/lib/orders/update/customer";
import {
  applySchedule,
  applyStatus,
  applyTrackingNote,
  applyStaff,
  applyHandover,
  applyOutlet,
  applyResources,
} from "@/lib/orders/update/fields";
import { applyPayment } from "@/lib/orders/update/payment";
import { applyWalletPayment } from "@/lib/orders/update/wallet";
import { saveDraft } from "@/lib/orders/update/save";
import { runStatusEffects } from "@/lib/orders/update/status-effects";
import { announceEdit } from "@/lib/orders/update/announce";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * GET /api/business/orders/:id - one record for the tenant.
 *
 * Serves the POS hydrate: opening a record from the orders list pushes
 * `?view=pos&orderId=...` and the workspace fetches this row to seed the
 * cart, mode, discounts and customer. This handler did not exist, so the
 * POS saw a 405 and silently opened an empty register.
 *
 * Returns the same `order` envelope as the PATCH save, with items
 * normalized for the same reason - the payload re-seeds a client draft,
 * and a legacy raw item list would put a zeroed price on screen.
 */
export async function GET(request, { params }) {
  const db = getDb();

  const { user, error } = await requirePermission(request, "orders", "read");

  if (error) return error;

  const { id: orderId } = await params;

  if (!orderId) {
    return err("Order id is required", 400);
  }

  const { rows: orderRows } = await db.query(
    `
      ${ORDER_PROJECTION}
      WHERE id=$1 AND "tenantId"=$2
      LIMIT 1
    `,
    [orderId, user.tenantId],
  );

  const order = orderRows[0];

  if (!order) {
    return err("Order not found", 404);
  }

  /*
   * A staff-role user may only hydrate their own assigned records. The
   * list already hides everything else, but this detail route is reachable
   * directly by id (POS deep links and URL edits), so the same scope has
   * to be enforced here. A 404 rather than a 403 avoids confirming that
   * another staff member's record exists.
   */
  const staffScopeId = await getStaffRecordScope(user);

  if (!staffScopeAllowsRecord(staffScopeId, order)) {
    return err("Order not found", 404);
  }

  return json({
    success: true,
    order: { ...order, items: normalizeOrderItems(order.items) },
  });
}

/**
 * DELETE /api/business/orders/:id - remove an order or booking appointment.
 *
 * A hard delete is only for records that have not become financial history.
 * A record with a live invoice, a completed workflow, or money already
 * applied is refused rather than silently cascading its invoice, ledger
 * entries and stock adjustments out of existence. Resetting/cancelling the
 * record first is the path that actually reverses those effects; deleting
 * afterwards is then safe.
 *
 * When the record is a booking, its `bookings` row is removed too - but only
 * if no other order still points at it, since several orders can share one
 * booking. `booking_resources` follows via ON DELETE CASCADE. Without this
 * the appointment would vanish from Orders while still holding a table/room.
 */

export async function DELETE(request, { params }) {
  const db = getDb();

  const { user, error } = await requirePermission(request, "orders", "delete");

  if (error) return error;

  const { id: orderId } = await params;

  if (!orderId) {
    return err("Order id is required", 400);
  }

  const { rows: orderRows } = await db.query(
    `
      SELECT
        id,
        status,
        "paymentStatus",
        "bookingId",
        "assignedStaffId",
        "walletApplied",
        "membershipWalletPaid"
      FROM orders
      WHERE id = $1 AND "tenantId" = $2
      LIMIT 1
    `,
    [orderId, user.tenantId],
  );

  const order = orderRows[0];

  if (!order) {
    return err("Order not found", 404);
  }

  // Deleting follows the edit rule: only the assigned staff member may.
  const staffScopeId = await getStaffRecordScope(user);

  if (!staffScopeCanEditRecord(staffScopeId, order)) {
    return err("Order not found", 404);
  }

  /*
   * An issued invoice is a financial document.
   * Do not delete an order while an issued invoice exists.
   */
  const { rows: invoiceRows } = await db.query(
    `
      SELECT number
      FROM invoices
      WHERE "orderId" = $1
        AND "tenantId" = $2
        AND status = 'issued'
      LIMIT 1
    `,
    [orderId, user.tenantId],
  );

  if (invoiceRows.length) {
    const number = invoiceRows[0].number ? ` (${invoiceRows[0].number})` : "";

    return err(
      `This record has an issued invoice${number}. This record cannot be deleted while an invoice exists. Cancel the invoice first or contact support.`,
      409,
    );
  }

  /*
   * Determine whether this booking belongs exclusively to this order.
   */
  const bookingId = order.bookingId || null;
  let deleteBooking = false;

  if (bookingId) {
    const { rows: siblingRows } = await db.query(
      `
        SELECT COUNT(*)::int AS count
        FROM orders
        WHERE "tenantId" = $1
          AND "bookingId" = $2
          AND id <> $3
      `,
      [user.tenantId, bookingId, orderId],
    );

    deleteBooking = Number(siblingRows[0]?.count || 0) === 0;
  }

  /*
   * Delete order and its exclusively owned booking in one transaction.
   *
   * Paid/completed warnings are handled by the frontend confirmation
   * dialog. They do not automatically block deletion here.
   */
  /* Read what the team earned on it now, while the order still exists. */
  const earnings = await captureOrderEarnings(db, { tenantId: user.tenantId, orderId }).catch(() => null);

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const deleteResult = await deleteOrderReturningStock(client, user.tenantId, orderId);

    if (deleteResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return err("Order not found or already deleted", 404);
    }

    if (deleteBooking) {
      await client.query(
        `
          DELETE FROM bookings
          WHERE id = $1 AND "tenantId" = $2
        `,
        [bookingId, user.tenantId],
      );
    }

    await client.query("COMMIT");
  } catch (deleteError) {
    await client.query("ROLLBACK").catch(() => {});
    throw deleteError;
  } finally {
    client.release();
  }

  /* The sale is gone: take back its commission and recalculate the incentives it counted toward. */
  await settleDeletedOrderEarnings(db, { tenantId: user.tenantId, orderId, userId: user.userId, captured: earnings });

  return json({ success: true }, 200);
}

/**
 * PATCH /api/business/orders/:id - tenant edits an order/booking
 * (items & prices, status, payment type / amount / status).
 *
 * `applyMembership` is the edit screen's "Apply membership discount"
 * consent: true re-derives the member's discount, false withdraws it
 * and restores the bill. Only valid on an open record with a linked
 * customer at a store with the membership module enabled.
 */
export async function PATCH(request, { params }) {
  const db = getDb();

  const { user, error } = await requirePermission(request, "orders", "edit");

  if (error) return error;

  const { id: orderId } = await params;

  if (!orderId) {
    return err("Order id is required", 400);
  }

  const body = await request.json();
  const invalid = refuseBody(privateBodies.businessOrder, body);
  if (invalid) return invalid;

  /* -------------------------------------------------------
     BEFORE SNAPSHOT

     Fetched once up front so change-detection for the audit
     trail and the status-transition side effects below both
     read the same pre-update values.
  ------------------------------------------------------- */

  const beforeSnapshot = await loadBeforeSnapshot(db, orderId, user.tenantId);

  if (!beforeSnapshot) {
    return err("Order not found", 404);
  }

  /*
   * Enforce record ownership before any write, including the membership
   * preview's find-or-create. A staff user can update the operational
   * status of their own assigned record, but cannot reach another staff
   * member's or an unassigned record by swapping the id in the URL.
   */
  const staffScopeId = await getStaffRecordScope(user);

  if (!staffScopeCanEditRecord(staffScopeId, beforeSnapshot)) {
    const canView = staffScopeAllowsRecord(staffScopeId, beforeSnapshot);

    return err(
      canView
        ? "You can view this bill, but only the staff member it is assigned to can change it."
        : "Order not found",
      canView ? 403 : 404,
    );
  }

  /*
   * The one UPDATE an edit builds up, with what has to follow it. `bookingSync`
   * holds the booking fields the order owns while the two layers are mirrored,
   * written after the order so resource occupancy cannot drift from it.
   */
  const draft = {
    setParts: [],
    values: [],
    index: 1,
    events: [],
    bookingSync: {},
    bookingRecordId: beforeSnapshot.bookingId || null,
    paymentChanged_fields: [],
  };
  const edit = { db, user, body, orderId, beforeSnapshot, draft };

  /*
   * The steps run in this order on purpose: a wallet draw commits money, so
   * what is checked before it and after it matters. Customer first, because the
   * membership checks and the price need the member this save will link.
   */
  const { effectiveCustomerId, newlyLinkedCustomerId } = await resolveEffectiveCustomer(edit);

  if (body.preview === true) {
    const preview = await previewEdit({ ...edit, effectiveCustomerId });
    if (preview.error) return err(preview.error, preview.status);

    return json(preview.body);
  }

  const reset = await checkReset(edit);
  if (reset.error) return err(reset.error, reset.status);
  const { hardResetRequested } = reset;

  const settled = await checkSettledEdit({ ...edit, hardResetRequested });
  if (settled.error) return err(settled.error, settled.status);

  const consent = await checkMembershipConsent({ ...edit, effectiveCustomerId });
  if (consent.error) return err(consent.error, consent.status);
  const { consentProvided, consentChanged } = consent;

  const priced = await applyPricing({ ...edit, effectiveCustomerId, consentProvided, consentChanged });
  if (priced.error) return err(priced.error, priced.status);
  const { resourcePricing, membershipDrawRequested, membership, recomputedTotal, nextMode } = priced;

  const customer = await applyCustomer({ ...edit, resourcePricing, newlyLinkedCustomerId });
  if (customer.error) return err(customer.error, customer.status);

  const schedule = await applySchedule(edit);
  if (schedule.error) return err(schedule.error, schedule.status);

  const billing = applyBilling(edit);
  if (billing.error) return err(billing.error, billing.status);

  const status = await applyStatus({ ...edit, nextMode, hardResetRequested });
  if (status.error) return err(status.error, status.status);

  const tracking = await applyTrackingNote(edit);
  if (tracking.error) return err(tracking.error, tracking.status);

  const payment = await applyPayment({ ...edit, membership, recomputedTotal, effectiveCustomerId });
  if (payment.error) return err(payment.error, payment.status);

  const allowed = await checkStaffAndOutlet(edit);
  if (allowed.error) return err(allowed.error, allowed.status);
  const { outletCheck } = allowed;

  const wallet = await applyWalletPayment({ ...edit, membership, membershipDrawRequested, recomputedTotal });
  if (wallet.error) return err(wallet.error, wallet.status);
  const { walletResult } = wallet;

  const staff = await applyStaff(edit);
  if (staff.error) return err(staff.error, staff.status);

  const handover = await applyHandover(edit);
  if (handover.error) return err(handover.error, handover.status);

  const outlet = await applyOutlet({ ...edit, outletCheck });
  if (outlet.error) return err(outlet.error, outlet.status);

  const resources = await applyResources({ ...edit, resourcePricing });
  if (resources.error) return err(resources.error, resources.status);

  /*
   * A wallet-only request has already committed its transaction by the
   * time we get here, so it must not fall through to "Nothing to update"
   * - the money is gone and the order is updated, this is a success.
   */
  if (!draft.setParts.length && !walletResult) {
    return err("Nothing to update", 400);
  }

  const saved = await saveDraft(edit);
  if (saved.error) return err(saved.error, saved.status);

  const before = beforeSnapshot;
  const { statusChanged } = await runStatusEffects({ ...edit, before, hardResetRequested });

  const { rows: orderRows } = await db.query(
    `
      ${ORDER_PROJECTION}
      WHERE id=$1 AND "tenantId"=$2
    `,
    [orderId, user.tenantId],
  );

  /*
   * Normalized before it is handed back: this response re-seeds the edit
   * screen's drafts, so a raw legacy item list coming back here would put
   * the ₹0 subtotal on screen again - and re-arm every rule that reads it
   * - even though the write itself was correct.
   */
  const updatedOrder = orderRows[0]
    ? { ...orderRows[0], items: normalizeOrderItems(orderRows[0].items) }
    : null;

  await announceEdit({ ...edit, before, updatedOrder, statusChanged });

  return json({
    success: true,
    order: updatedOrder,
    /*
     * The amount actually moved, which the server may have clamped to the
     * outstanding balance. The client reconciles to this rather than to
     * what it asked for, so a capped draw never leaves the bill looking
     * wrong with no explanation.
     */
    wallet: walletResult
      ? {
          type: walletResult.type,
          moved: walletResult.moved,
          clamped: walletResult.clamped,
          balanceAfter: walletResult.balanceAfter,
          walletApplied: walletResult.walletApplied,
        }
      : null,
  });
}
