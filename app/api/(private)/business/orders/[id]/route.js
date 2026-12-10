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
  getTenantEnabledModules,
} from "@/lib/wallet";
import { createInvoiceForOrder, cancelInvoiceForOrder } from "@/lib/invoices";
import {
  deductProductStockForOrder,
  deductStockForOrder,
  restoreProductStockForOrder,
  restoreStockForOrder,
} from "@/lib/inventory";
import {
  applyMembershipDiscount,
  recordMembershipUsage,
  reverseMembershipUsage,
} from "@/lib/membership";
import { validateOutletForWrite } from "@/lib/outlets";
import { ensureCustomerRecord } from "@/lib/customers";
import { logOrderEvent } from "@/lib/order-events";
import { normalizeOrderItems } from "@/lib/order-items";
import { applyVariantCombinationPricing } from "@/lib/order-product-pricing";
import {
  createCustomerNotification,
  createNotification,
} from "@/lib/notifications";
import { resolveAssignedStaffId } from "@/lib/assign-staff";
import {
  applyResourcePricing,
  createBooking,
  normalizeBookingType,
  normalizeResourceIds,
  setBookingResources,
} from "@/lib/bookings";
import { isBookingMode } from "@/lib/record-access";
import {
  getStaffRecordScope,
  staffScopeAllowsRecord,
} from "@/lib/staff-access";
import { moveOrderWallet } from "@/lib/order-wallet";
import {
  processCouponRewardForOrder,
  clawbackRedeemerBonus,
} from "@/lib/coupons";
import {
  DEFAULT_ORDER_STATUS,
  DELIVERY_ONLY_STATUSES,
  canEditRecord,
  getOrderStatusLabel,
  isTerminalStatus,
  normalizeOrderStatus,
} from "@/lib/order-status";
import {
  canonicalStatusKey,
  getStatusLabel,
  kindForMode,
  resolveOrderStatusSettings,
  resolveTenantStatus,
} from "@/lib/order-status-config";
import {
  PAYMENT_SOURCES,
  DEFAULT_PAYMENT_SOURCE,
  normalizePaymentSource,
  drawsMembershipAtCompletion,
} from "@/lib/payment-source";
import { getMembershipAllowance } from "@/lib/membership";
import { supportsDelivery } from "@/lib/business-capabilities";
import { computeOrderPricing } from "@/lib/order-pricing";
import {
  externalPaymentsTotal,
  normalizeOrderPayments,
  orderBalanceDue,
  orderPaidTotal,
  paymentsTotal,
} from "@/lib/order-payments";

/**
 * Body fields that describe WHAT was sold, FOR whom, WHEN and BY whom.
 *
 * Refused once a record is `completed` or `cancelled` - see SETTLED RECORDS
 * ARE READ-ONLY in the PATCH handler. Listed by name so a new editable field
 * has to be added here deliberately rather than inheriting editability from
 * the fact that nobody thought about it.
 *
 * `status` is absent because leaving a terminal status is checked separately
 * (it requires an explicit reset). `walletReturn`, `walletDraw` and
 * `applyMembership` are absent for reasons spelled out at that check.
 */
const SETTLED_RECORD_FIELDS = [
  "items",
  "customer",
  "scheduledAt",
  "assignedStaffId",
  "resourceId",
  "resourceIds",
  "resourceQuantities",
  "outletId",
  "paymentType",
  "paymentAmount",
  "paymentSource",
  "manualDiscount",
  "taxRate",
  "payments",
  "trackingNote",
];

/**
 * The subset of a record that may still be written after it has completed,
 * but ONLY while it still carries an unpaid balance.
 *
 * Completion is not the same thing as settlement. An order can reach
 * `completed` before the counter has collected the money for it (the
 * register and the orders screen both allow this on purpose), and the
 * invoice it issued then remains payable - exactly like a bill handed to a
 * customer. Locking the payment fields at completion left those records
 * unpayable: the register showed "already settled" and the server refused
 * the write, even though nothing had been collected.
 *
 * These fields record money against the bill; they do not re-price it, so
 * allowing them cannot change what was sold or what the invoice says. A
 * record that has already collected its total stays fully locked, and a
 * cancelled record never takes payment.
 */
const PAYMENT_COLLECTION_FIELDS = [
  "paymentType",
  "paymentAmount",
  "paymentSource",
  "payments",
];

/*
 * An order gets exactly one invoice (unique index on invoices."orderId"),
 * created automatically when the order is completed. Selected as a LATERAL
 * so the unqualified column list below stays valid - the aliases here
 * deliberately avoid colliding with the orders column names.
 */
const INVOICE_JOIN = `
  LEFT JOIN LATERAL (
    SELECT i.id AS "invoiceId", i.number AS "invoiceNumber", i.status AS "invoiceStatus"
    FROM invoices i
    WHERE i."orderId" = orders.id
      AND i."tenantId" = orders."tenantId"
    LIMIT 1
  ) inv ON TRUE
`;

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
    "trackingNote",
    notes,
    items,
    subtotal,
    "deliveryFee",
    total,
    status,
    "paymentType",
    "paymentAmount",
    "paymentStatus",
    "paymentScreenshot",
    "walletApplied",
    "membershipWalletPaid",
    "pointsRedeemed",
    "pointsEarned",
    "discount",
    "assignedStaffId",
    "resourceId",
    "bookingId",
    "membershipApplied",
    "membershipItems",
    "membershipEligibleAmount",
    "membershipDiscount",
    "membershipPlanId",
    "membershipId",
    "manualDiscount",
    "taxRate",
    "taxAmount",
    "payments",
    "paidItems",
    "token",
    "tokenDate",
    "tokenNumber",
    "deliveryFee",
    "paymentSource",
    "checkOut",
    nights,
    "createdAt",
    COALESCE(
      (
        SELECT json_agg(
          br."resourceId"
          ORDER BY br."createdAt" ASC, br."resourceId" ASC
        )
        FROM booking_resources br
        WHERE br."bookingId" = orders."bookingId"
          AND br."tenantId" = orders."tenantId"
      ),
      CASE
        WHEN orders."resourceId" IS NOT NULL
          THEN json_build_array(orders."resourceId")
        ELSE NULL
      END
    ) AS "resourceIds",
    COALESCE(
      (
        SELECT json_object_agg(
          br."resourceId",
          COALESCE(br.quantity, 1)
        )
        FROM booking_resources br
        WHERE br."bookingId" = orders."bookingId"
          AND br."tenantId" = orders."tenantId"
      ),
      CASE
        WHEN orders."resourceId" IS NOT NULL
          THEN json_build_object(
            orders."resourceId",
            COALESCE(
              (orders.customer->'resourceQuantities'->>orders."resourceId")::int,
              1
            )
          )
        ELSE NULL
      END
    ) AS "resourceQuantities",
    inv."invoiceId",
    inv."invoiceNumber",
    inv."invoiceStatus"
  FROM orders${INVOICE_JOIN}
`;

/**
 * Normalizing an item list is shared with the list/customer read paths -
 * see lib/order-items.js. One implementation, because the local copy
 * used to read `unitPrice` only, and saving a booking written before the
 * booking route stored canonical lines zeroed its price permanently.
 */

/** Line subtotal for a normalised item list. */
function itemsSubtotal(items) {
  return items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
}

/**
 * Re-derive the membership discount for an edited item set.
 *
 * The discount is scope-aware - plan scope, per-item usage limits and the
 * shared-run cap are all resolved server-side - so the browser can only
 * ever show a preview of it. `applyMembershipDiscount` is read-only (the
 * balance is consumed separately, on completion), which makes it safe to
 * call both for the live preview and when persisting an edit.
 *
 * Consent (`applyMembership`) is the owner's live choice from the edit
 * screen's "Apply membership discount" toggle, mirroring the counter at
 * creation. A member who declined stays declined until the toggle moves,
 * and un-ticking clears the stored discount so the bill returns to
 * subtotal + delivery fee. A store with the membership module disabled is
 * left untouched.
 *
 * Returns the full membership set - including membershipId /
 * membershipPlanId, which completion keys off to settle the credit - so
 * applying a discount in an edit actually records the run behind it.
 */
async function recomputeMembership({
  tenantId,
  order,
  items,
  applyMembership = false,
  recompute = true,
  /*
   * Defaults to the record's stored link, but the caller can pass the
   * id this request is *about to* establish, so a record that wasn't
   * linked yet still gets a real figure instead of silently bailing.
   */
  customerId = order.customerId,
}) {
  const stored = {
    membershipApplied:
      order.membershipApplied === undefined ? null : order.membershipApplied,
    membershipDiscount: Math.max(0, Number(order.membershipDiscount || 0)),
    membershipItems: Array.isArray(order.membershipItems)
      ? order.membershipItems
      : [],
    membershipEligibleAmount: Number(order.membershipEligibleAmount || 0),
    membershipPlanId: order.membershipPlanId || null,
    membershipId: order.membershipId || null,
    recomputed: false,
  };

  if (!recompute) {
    return stored;
  }

  const status = String(order.status || "").toLowerCase();

  if (status === "completed" || status === "cancelled") {
    return stored;
  }

  if (!customerId) {
    return stored;
  }

  const modules = await getTenantEnabledModules(tenantId);

  if (!modules.includes("membership")) {
    return stored;
  }

  const result = await applyMembershipDiscount({
    tenantId,
    customerId: String(customerId),
    items: items.map((item) => ({
      productId: String(item.productId || item.id || ""),
      name: item.name,
      qty: item.qty,
      unitPrice: item.unitPrice,
    })),
    applyMembership: applyMembership === true,
  });

  return {
    membershipApplied: result.membershipApplied,
    membershipDiscount: Math.max(0, Number(result.membershipDiscount || 0)),
    membershipItems: Array.isArray(result.membershipItems)
      ? result.membershipItems
      : [],
    membershipEligibleAmount: Number(result.membershipEligibleAmount || 0),
    membershipPlanId: result.membershipPlanId,
    membershipId: result.membershipId,
    recomputed: true,
  };
}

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

  await ensureSchema();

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

  await ensureSchema();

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

  // Enforce the same staff visibility rule as GET/PATCH.
  const staffScopeId = await getStaffRecordScope(user);

  if (!staffScopeAllowsRecord(staffScopeId, order)) {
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
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const deleteResult = await client.query(
      `
        DELETE FROM orders
        WHERE id = $1 AND "tenantId" = $2
      `,
      [orderId, user.tenantId],
    );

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
        "deliveryFee",
        "trackingNote",
        "walletApplied",
        "membershipWalletPaid",
        "pointsRedeemed",
        "pointsEarned",
        discount,
        "membershipId",
        "membershipPlanId",
        "membershipDiscount",
        "membershipApplied",
        "membershipItems",
        "membershipEligibleAmount",
        "manualDiscount",
        "taxRate",
        "taxAmount",
        "payments",
        "token",
        "tokenDate",
        "tokenNumber",
        "refundProcessed",
        "paymentType",
        "paymentAmount",
        "paymentStatus",
        "paymentSource",
        "scheduledAt",
        "assignedStaffId",
        "resourceId",
        "bookingId",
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

  /*
   * Booking fields the order owns while the two layers are mirrored.
   * Collected as the order fields are validated, then written after the
   * order update so resource occupancy cannot drift from the order.
   */
  let bookingRecordId = beforeSnapshot.bookingId || null;
  const bookingSync = {};

  /*
   * Enforce record ownership before any write, including the membership
   * preview's find-or-create. A staff user can update the operational
   * status of their own assigned record, but cannot reach another staff
   * member's or an unassigned record by swapping the id in the URL.
   */
  const staffScopeId = await getStaffRecordScope(user);

  if (!staffScopeAllowsRecord(staffScopeId, beforeSnapshot)) {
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
     EFFECTIVE CUSTOMER (resolved before anything reads it)

     The membership needs a *linked* member, and the link is derived
     from the phone on the record. Resolving it here - before the
     preview, the consent guards and the recompute - is what lets the
     owner link a member and apply their discount in the SAME save.

     Reading the pre-edit `customerId` instead rejected exactly that
     flow ("Link a customer to this record before using a membership")
     while the edit screen happily offered the toggle, because the
     linking that the same request performs happens further down.

     Also backfills records that already carry a phone but a NULL
     `customerId` (walk-ins, legacy rows). Their phone never
     "changes", so the relink below used to leave them unlinkable
     forever - and the membership permanently unreachable.
  ------------------------------------------------------- */

  const incomingPhone = String(body.customer?.phone ?? "").trim();
  const storedPhone = String(beforeSnapshot.customer?.phone ?? "").trim();
  const requestedPhone = incomingPhone || storedPhone;

  /*
   * A CHANGED phone is a re-link, and it has to be resolved up here for the
   * same reason the unlinked case is.
   *
   * The guard used to read `!effectiveCustomerId` alone, so the lookup only
   * ever ran for a record carrying no customer at all. Switching a record from
   * a non-member to a member therefore priced the membership against the
   * customer the record was LEAVING: both the preview and the save answered
   * `membershipDiscount: 0`, and the screen said exactly that - "the discount
   * on this bill comes out at zero" - on a bill that did carry one. The
   * relink further down did still happen, but only after the discount had
   * already been decided, so a save put the member on the record and left the
   * benefit unpriced.
   *
   * `ensureCustomerRecord` is find-or-create by phone, so this stays
   * idempotent and cannot duplicate a directory entry.
   */
  const customerRelinking =
    Boolean(incomingPhone) && incomingPhone !== storedPhone;

  let effectiveCustomerId = beforeSnapshot.customerId || null;
  let newlyLinkedCustomerId = null;

  if (requestedPhone && (!effectiveCustomerId || customerRelinking)) {
    newlyLinkedCustomerId = await ensureCustomerRecord({
      tenantId: user.tenantId,
      phone: requestedPhone,
      name: body.customer?.name || beforeSnapshot.customer?.name || null,
      source: "walkin",
    });

    effectiveCustomerId = newlyLinkedCustomerId || effectiveCustomerId;
  }

  /* -------------------------------------------------------
     PREVIEW (no writes)

     The POS recalculates the membership discount while the business
     edits items, so the "Membership discount" row is not frozen until
     the next save. Deliberately placed before any write: the preview
     runs the same recompute as the real edit below and returns early
     without persisting a thing.

     One thing does reach the database ahead of it - the find-or-create
     above, when the owner has picked a customer this record was not on.
     That row is what the save is about to create anyway, so a preview
     arriving first changes nothing but the order of two identical
     writes. Worth stating rather than leaving to be rediscovered as
     "the preview is not read-only after all".
  ------------------------------------------------------- */

  if (body.preview === true) {
    if (!Array.isArray(body.items)) {
      return err("Items are required for a preview", 400);
    }

    const previewItems = normalizeOrderItems(body.items);
    const combinationPricing = await applyVariantCombinationPricing(
      db,
      user.tenantId,
      previewItems,
    );

    if (!combinationPricing.ok) {
      return err(combinationPricing.error, 400);
    }

    const subtotal = itemsSubtotal(combinationPricing.items);

    const deliveryFee = Number(beforeSnapshot.deliveryFee || 0);

    const membership = await recomputeMembership({
      tenantId: user.tenantId,
      order: beforeSnapshot,
      customerId: effectiveCustomerId,
      items: combinationPricing.items,
      applyMembership: body.applyMembership === true,
    });

    const pricing = computeOrderPricing({
      subtotal,
      deliveryFee,
      membershipDiscount: membership.membershipDiscount,
      manualDiscount:
        body.manualDiscount !== undefined
          ? body.manualDiscount
          : beforeSnapshot.manualDiscount,
      taxRate:
        body.taxRate !== undefined ? body.taxRate : beforeSnapshot.taxRate,
    });

    return json({
      ok: true,
      preview: {
        subtotal: pricing.subtotal,
        deliveryFee: pricing.deliveryFee,
        total: pricing.total,
        manualDiscount: pricing.manualDiscount,
        taxRate: pricing.taxRate,
        taxAmount: pricing.taxAmount,
        membershipApplied: membership.membershipApplied,
        membershipDiscount: pricing.membershipDiscount,
        membershipItems: membership.membershipItems,
        membershipEligibleAmount: membership.membershipEligibleAmount,
        recomputed: membership.recomputed,
      },
    });
  }

  /* -------------------------------------------------------
     SETTLED RECORDS ARE READ-ONLY, AND A RESET IS THE ONLY WAY BACK

     Reaching `completed` or `cancelled` is not a label change: it has
     issued an invoice, deducted stock, awarded loyalty points, grown
     lifetime spend and moved money out of one or both of the customer's
     wallets. Re-pricing or re-scheduling the record afterwards would leave
     all of that describing a bill that no longer exists - and did so,
     because nothing here used to check.

     The client greys the same controls out (app/business/orders/page.js
     `recordLocked`), but the server is the authority: a UI that is merely
     out of date must not be able to rewrite a settled record.

     `hardReset` is the deliberate exception, and it is deliberately
     separate from "set the status to pending". Before this, dragging the
     status dropdown away from `completed` unwound the wallet, the
     membership run, the points and the coupon bonus as a silent
     side effect of an ordinary save - with no permission check, no
     confirmation and one generic `status_changed` row as the audit
     trail. That is the opposite of a reset.
  ------------------------------------------------------- */

  const explicitReset = body.hardReset === true;

  /*
   * Dragging a settled record back to an open status (completed → pending,
   * cancelled → confirmed, ...) is a re-open, whichever way the client asks
   * for it. Instead of refusing the request and making the owner press a
   * separate reset button, it is promoted here to a full reset: the money
   * machinery below unwinds and the audit trail says what actually
   * happened. Role-gated just below.
   *
   * Moving between the two terminal states (completed ⇄ cancelled) is
   * deliberately NOT a reset - an ordinary, audited status change, with
   * the transition machinery below handling invoice, stock and refunds
   * per move.
   */
  const implicitTarget = normalizeOrderStatus(body.status);

  const implicitReset =
    !explicitReset &&
    implicitTarget !== null &&
    !isTerminalStatus(implicitTarget) &&
    isTerminalStatus(beforeSnapshot);

  const hardResetRequested = explicitReset || implicitReset;

  if (hardResetRequested) {
    /*
     * Three things are worth resetting, and they are not the same thing:
     *
     *   a settled record   completed or cancelled - it has issued an
     *                     invoice, deducted stock, moved money.
     *   a paid record      money is out of a wallet but the completion
     *                     save never landed, so it is still `pending`.
     *   a covered bill     the member's discount settled it in full. No
     *                     money moved and no invoice exists - but the
     *                     record is fixed all the same.
     *
     * The second is the commoner mistake, and it used to have no way out at
     * all: a wallet draw commits the moment it is pressed, so "paid but not
     * yet completed" is a state the record sits in whenever the owner draws
     * the full amount and then decides the order was wrong. Refusing a reset
     * there would leave the money gone with no button that gives it back.
     *
     * The third is covered below, with its own reasoning.
     */
    const hasMoneyOut = Number(beforeSnapshot.walletApplied || 0) > 0;

    /*
     * The third case, and the one this guard was missing.
     *
     * A bill that owes nothing at all - a member's discount covered it in
     * full - is fixed on the edit screen: the items lock and the status
     * completes itself, both because "no more can be added once payment is
     * made" plainly covers a bill that was never owed anything. But nothing
     * had moved, so neither of the two conditions below was true and the
     * reset was refused.
     *
     * Which mattered only because the status dropdown is locked there too.
     * A record that cannot be edited, cannot be re-statused and cannot be
     * reset is not locked, it is stranded: the owner would have to cancel
     * the whole thing in the database. So the reset is allowed here, and it
     * has no work to do - `resetUnwindsMoney` is false, so no refund, no
     * invoice, no stock, no points. It amounts to a confirmed and audited
     * status change, which is precisely what should be required to undo an
     * automatic one.
     *
     * Mirrors `billSettled` in the client: items present, and nothing owing.
     */
    const settledBill =
      Array.isArray(beforeSnapshot.items) &&
      beforeSnapshot.items.length > 0 &&
      Math.max(
        0,
        Number(beforeSnapshot.total || 0) -
          Number(beforeSnapshot.walletApplied || 0),
      ) <= 0;

    if (!isTerminalStatus(beforeSnapshot) && !hasMoneyOut && !settledBill) {
      return err(
        "This record is neither settled nor holding any payment, so there's nothing to reset",
        400,
      );
    }

    /*
     * Same role set as staff assignment (see STAFF below). A reset hands
     * real money back and re-opens an issued invoice, which is at least as
     * consequential as moving who served the customer - and it is the one
     * action in this route with no natural undo, so it is gated the same
     * way rather than left open to whoever can edit orders.
     */
    if (!["owner", "manager", "super_admin"].includes(user.role)) {
      return err(
        implicitReset
          ? "Only the owner or a manager can re-open a settled record"
          : "Only the owner or a manager can reset a settled record",
        403,
      );
    }

    if (
      explicitReset &&
      normalizeOrderStatus(body.status) !== DEFAULT_ORDER_STATUS
    ) {
      return err("A reset can only put a record back to pending", 400);
    }
  }

  if (!hardResetRequested && !canEditRecord(beforeSnapshot)) {
    const normalizedStoredStatus = String(
      beforeSnapshot.status || "",
    ).toLowerCase();

    /*
     * A completed record that still owes money is closed, not settled.
     *
     * The invoice issued at completion is payable, and money collected
     * afterwards (cash / UPI / card at the counter) is a normal receipt
     * against it. Only the fields that RECORD that money are reachable;
     * everything that describes what was sold stays locked.
     *
     * Cancelled records take no payment at all, and a completed record
     * that has already collected its total is genuinely settled - both
     * fall through to the old read-only answer.
     */
    const collectingBalance =
      normalizedStoredStatus === "completed" &&
      orderBalanceDue(beforeSnapshot) > 0.01;

    const settledEdits = SETTLED_RECORD_FIELDS.filter(
      (field) =>
        body[field] !== undefined &&
        !(collectingBalance && PAYMENT_COLLECTION_FIELDS.includes(field)),
    );

    if (settledEdits.length > 0) {
      return err(
        `A ${beforeSnapshot.status} record can't be edited. Reset it first if something needs to change.`,
        409,
      );
    }

    /*
     * `paymentStatus` is not in SETTLED_RECORD_FIELDS (an open record has
     * always been able to correct it), so guard the one thing it could do
     * here: mark a record paid without collecting anything on it.
     */
    const paymentStatusChanging =
      body.paymentStatus !== undefined &&
      String(body.paymentStatus || "unpaid")
        .trim()
        .toLowerCase() !==
        String(beforeSnapshot.paymentStatus || "unpaid").toLowerCase();

    if (!collectingBalance && paymentStatusChanging) {
      return err(
        `A ${beforeSnapshot.status} record can't be edited. Reset it first if something needs to change.`,
        409,
      );
    }

    if (body.walletDraw !== undefined) {
      return err("A settled record can't take wallet payment", 409);
    }
  }

  /* -------------------------------------------------------
     MEMBERSHIP CONSENT (edit-screen toggle)

     The owner can apply or withdraw the member's discount on
     a record that is still open. Guarded up front so the UI
     can't be out of sync with what the server will accept:
     a completed or cancelled record has had its credit spent
     and an invoice issued, an unlinked record has no member,
     and a store with the module off offers no memberships.
  ------------------------------------------------------- */

  const consentProvided = body.applyMembership !== undefined;

  /*
   * Only a consent that actually MOVES counts as a change.
   *
   * The edit screen always forwards its toggle with the save, so an
   * untouched `false` is not a request to withdraw a discount. Treating
   * it as one made every save of an unlinked record fail with a
   * membership error the owner never asked for - including plain status
   * and payment updates.
   */
  const consentChanged =
    consentProvided &&
    (beforeSnapshot.membershipApplied === true) !==
      (body.applyMembership === true);

  if (consentChanged) {
    /*
     * The status this save PRODUCES, not the one it inherited - otherwise
     * a single request could apply a discount and complete the bill in
     * one go, slipping past the "settled bills are locked" rule this
     * guard exists to enforce.
     */
    const nextStatus = String(
      body.status ?? beforeSnapshot.status ?? "",
    ).toLowerCase();

    if (nextStatus === "completed" || nextStatus === "cancelled") {
      return err(
        "Membership discount can't be changed on a completed or cancelled record",
        400,
      );
    }

    /*
     * `effectiveCustomerId`, not the stored one: this is the id the save
     * is about to persist, so linking a member and applying their
     * discount together is accepted.
     */
    if (!effectiveCustomerId) {
      return err(
        "Link a customer to this record before using a membership",
        400,
      );
    }

    const modules = await getTenantEnabledModules(user.tenantId);

    if (!modules.includes("membership")) {
      return err("Memberships are not enabled for this store", 400);
    }
  }

  /* -------------------------------------------------------
     ITEMS + PRICES (recompute subtotal/total server-side)
  ------------------------------------------------------- */

  const itemsProvided = Array.isArray(body.items);

  /*
   * Resource lines on a saved booking are re-priced from the resource row,
   * not trusted from the edit form. The same helper the create/quote paths
   * use also caps each unit count at `stockQty` and validates active ids.
   */
  const resourcePricingProvided =
    itemsProvided ||
    body.resourceIds !== undefined ||
    body.resourceId !== undefined ||
    body.resourceQuantities !== undefined;

  let resourcePricing = {
    ok: true,
    items: null,
    resourceIds: null,
    resourceId: null,
    resourceQuantities: null,
  };

  if (resourcePricingProvided) {
    resourcePricing = await applyResourcePricing(db, {
      tenantId: user.tenantId,
      items: itemsProvided
        ? normalizeOrderItems(body.items)
        : normalizeOrderItems(beforeSnapshot.items),
      resourceQuantities: body.resourceQuantities,
      resourceIds: [
        body.resourceId,
        ...(Array.isArray(body.resourceIds) ? body.resourceIds : []),
      ],
      scheduledAt: body.scheduledAt,
      checkOut: body.checkOut,
      nights: body.nights,
      outletId: body.outletId,
      /* The record being edited must not count against itself. */
      excludeOrderId: orderId,
    });

    if (!resourcePricing.ok) {
      return err(resourcePricing.error, 400);
    }

    if (itemsProvided) {
      const combinationPricing = await applyVariantCombinationPricing(
        db,
        user.tenantId,
        resourcePricing.items,
      );

      if (!combinationPricing.ok) {
        return err(combinationPricing.error, 400);
      }

      resourcePricing.items = combinationPricing.items;
    }
  }

  /*
   * A draw from the membership pot, resolved here rather than at the wallet
   * block further down because it changes what this block has to do.
   *
   * Settling from membership credit requires the record to carry its
   * membership run - that id is what `recordMembershipUsage` books the draw
   * against - and the run is only ever written by the recompute below. So a
   * bare draw (which sends no items and no consent) used to arrive at a record
   * with no membershipId and be refused with "not on a membership, so there
   * is no credit to draw from it": the pot the owner could see, and the one
   * the server would allow, were decided by different things.
   *
   * The fix is not to relax `moveMembershipCredit` - a record genuinely
   * without a run must not have credit taken from it. It is to make the draw
   * imply the membership state it depends on, which is the same rule the
   * edit screen now derives: the membership pot implies the discount, and the
   * discount implies the run. One rule, enforced on both sides of the wire.
   */
  const membershipDrawRequested =
    body.walletDraw !== undefined &&
    String(body.walletPot || "wallet")
      .trim()
      .toLowerCase() === "membership";

  /*
   * Hoisted out of the block below because the wallet draw needs it, and the
   * draw happens BEFORE the order UPDATE that would have persisted it.
   *
   * `moveOrderWallet` is deliberately its own transaction so a failure leaves
   * the record untouched, which means it cannot see anything this request has
   * computed - only what was already on the row. A draw that implies a
   * discount therefore has to be handed its own figures explicitly, or it
   * prices the draw against the bill as it was before the discount and takes
   * credit for money the member was never going to owe.
   */
  let membership = null;

  /*
   * The bill as this request re-prices it. Null until the block below has
   * run, and only ever read by a wallet draw - which is what guarantees the
   * block has run by then: `membershipDrawRequested` is one of the block's
   * three triggers, and a general draw only reads it after sending a consent
   * of its own, which is the second.
   */
  let recomputedTotal = null;

  const pricingProvided =
    body.manualDiscount !== undefined || body.taxRate !== undefined;

  const modeProvided = body.mode !== undefined;

  const nextMode = modeProvided
    ? String(body.mode || "pickup").trim()
    : beforeSnapshot.mode;

  let nextDeliveryFee = Number(beforeSnapshot.deliveryFee || 0);

  if (modeProvided) {
    const { rows: tenantRows } = await db.query(
      `
        SELECT template, "deliveryFee"
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
      [user.tenantId],
    );

    nextDeliveryFee =
      nextMode === "delivery" && supportsDelivery(tenantRows[0]?.template)
        ? Number(tenantRows[0]?.deliveryFee || 0)
        : 0;
  }

  if (
    itemsProvided ||
    consentProvided ||
    membershipDrawRequested ||
    pricingProvided ||
    modeProvided
  ) {
    /*
     * Normalized: when the request carries no item list, the bill is
     * re-derived from what is STORED, and a booking written before the
     * booking route stored canonical lines would otherwise re-price to
     * ₹0 the moment anything else on it was touched - membership
     * consent or a draw is enough to reach this block.
     */
    const beforeItems = normalizeOrderItems(beforeSnapshot.items);

    const normalizedItems = itemsProvided
      ? resourcePricing.items || normalizeOrderItems(body.items)
      : beforeItems;

    const subtotal = itemsSubtotal(normalizedItems);

    const deliveryFee = nextDeliveryFee;

    const itemsChanged =
      itemsProvided &&
      (normalizedItems.length !== beforeItems.length ||
        normalizedItems.some((item, i) => {
          const prev = beforeItems[i];

          return (
            !prev ||
            (prev.name || "") !== (item.name || "") ||
            Number(prev.qty || 0) !== Number(item.qty || 0) ||
            Number(prev.unitPrice || 0) !== Number(item.unitPrice || 0)
          );
        }));

    /*
     * Re-derive the membership discount for the edited item set rather
     * than reusing the snapshot taken when the order was created: the
     * discount only applies to eligible items and is capped by the
     * member's remaining balance, so adding or removing a line has to
     * move the number. The stored total convention still holds -
     * total = subtotal + deliveryFee − membershipDiscount.
     *
     * Recomputed only when the lines actually moved or the owner
     * flipped the toggle: a save that touches just the payment fields
     * must not quietly shrink the total because the member's balance
     * happened to change elsewhere in between.
     *
     * A membership draw is the third trigger. Not for the discount's sake -
     * this is the only path that puts `membershipId` on the record, and
     * without it the draw has nothing to book against and is refused.
     */
    membership = await recomputeMembership({
      tenantId: user.tenantId,
      order: beforeSnapshot,
      customerId: effectiveCustomerId,
      items: normalizedItems,
      /*
       * Consent wins when it was sent: the body said which way the toggle
       * is, and guessing over an explicit answer would be worse than
       * honouring it. Failing that a membership draw means the discount is
       * on - the pot and the discount are one decision, and a draw that
       * quietly left the bill at full price while booking the run would
       * charge the member the credit without giving them the benefit.
       */
      applyMembership: consentProvided
        ? body.applyMembership === true
        : membershipDrawRequested || beforeSnapshot.membershipApplied === true,
      recompute: itemsChanged || consentChanged || membershipDrawRequested,
    });

    const membershipDiscount = membership.membershipDiscount;

    const pricing = computeOrderPricing({
      subtotal,
      deliveryFee,
      membershipDiscount,
      manualDiscount:
        body.manualDiscount !== undefined
          ? body.manualDiscount
          : beforeSnapshot.manualDiscount,
      taxRate:
        body.taxRate !== undefined ? body.taxRate : beforeSnapshot.taxRate,
    });

    const total = pricing.total;

    recomputedTotal = total;

    if (itemsProvided) {
      setParts.push(`"items"=$${index++}::jsonb`);
      values.push(JSON.stringify(normalizedItems));
    }

    if (modeProvided) {
      setParts.push(`"mode"=$${index++}`);
      values.push(nextMode);

      setParts.push(`"deliveryFee"=$${index++}`);
      values.push(nextDeliveryFee);
    }

    setParts.push(`"subtotal"=$${index++}`);
    values.push(pricing.subtotal);

    setParts.push(`"manualDiscount"=$${index++}`);
    values.push(pricing.manualDiscount);

    setParts.push(`"taxRate"=$${index++}`);
    values.push(pricing.taxRate);

    setParts.push(`"taxAmount"=$${index++}`);
    values.push(pricing.taxAmount);

    setParts.push(`"total"=$${index++}`);
    values.push(total);

    if (membership.recomputed) {
      setParts.push(`"membershipApplied"=$${index++}`);
      values.push(membership.membershipApplied);

      setParts.push(`"membershipDiscount"=$${index++}`);
      values.push(membershipDiscount);

      setParts.push(`"membershipItems"=$${index++}::jsonb`);
      values.push(JSON.stringify(membership.membershipItems));

      setParts.push(`"membershipEligibleAmount"=$${index++}`);
      values.push(membership.membershipEligibleAmount);

      /*
       * The run behind the discount. Completion settles the credit
       * against membershipId, so applying a discount without it
       * would grant the benefit and never draw the allowance -
       * and withdrawing one must clear it so nothing settles.
       */
      setParts.push(`"membershipPlanId"=$${index++}`);
      values.push(membership.membershipPlanId);

      setParts.push(`"membershipId"=$${index++}`);
      values.push(membership.membershipId);
    }

    /*
     * The discount can move without consent being sent, when a membership
     * draw implied it. `consentChanged` alone would leave that re-price
     * unlogged - a bill that got cheaper with nothing in the timeline to
     * say why.
     */
    const discountWasOn = beforeSnapshot.membershipApplied === true;
    const discountIsOn = membership.membershipApplied === true;

    const membershipStateMoved =
      consentChanged ||
      (membership.recomputed &&
        !consentProvided &&
        discountWasOn !== discountIsOn);

    if (membershipStateMoved) {
      events.push({
        eventType: "membership_changed",
        summary: discountIsOn
          ? `Membership discount applied (−${Math.round(membershipDiscount)})`
          : "Membership discount removed",
        detail: {
          before: discountWasOn,
          after: discountIsOn,
          membershipDiscount,
          /*
           * Why there was no toggle to click. Without this the entry reads
           * as a consent the owner gave, on a screen that no longer offers
           * one - the kind of history that cannot be reconciled with the
           * screen it was produced by.
           */
          ...(consentChanged ? {} : { impliedBy: "membership_wallet_draw" }),
        },
      });
    }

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
          ? (existing.guests ?? null)
          : Number(gets("guests", existing.guests)),
      /*
       * Keep the shared stay snapshot when a generic edit touches the
       * customer block, and mirror the per-resource counts written to the
       * booking layer on this save.
       */
      ...(existing.stay ? { stay: existing.stay } : {}),
      resourceQuantities:
        resourcePricing.resourceQuantities !== null
          ? resourcePricing.resourceQuantities
          : existing.resourceQuantities || {},
    };

    /*
     * A linked record must keep a name or a phone.
     *
     * This used to be unconditional, and unconditional was right: the edit
     * screen let you type both, so an empty block meant the owner had cleared
     * a customer by accident. Refusing it was the guard against quietly
     * detaching somebody from a bill.
     *
     * That reasoning died with the editable fields. Name and phone are read
     * from the directory now - there is no way to clear them from the order -
     * so an empty identity can only mean the record never had a customer. And
     * on such a record the block is legitimate: a booking with a typed-in
     * location and no customer is a real thing, and rejecting it would strand
     * the address the owner just entered with no field left to type a name
     * into.
     *
     * So the guard is now tied to what it was protecting: the link. A record
     * with a `customerId` cannot be saved with its customer blanked out.
     */
    if (beforeSnapshot.customerId && !customer.name && !customer.phone) {
      return err("Customer name or phone is required", 400);
    }

    setParts.push(`"customer"=$${index++}::jsonb`);
    values.push(JSON.stringify(customer));

    /*
     * Re-link the customer account when the phone changes so the
     * activity history stays attached to the right directory entry.
     *
     * A record that carries a phone but no `customerId` is linked too:
     * its phone never "changes", so the change-only condition left
     * walk-ins and legacy rows permanently unlinkable - and the
     * membership permanently unreachable. `newlyLinkedCustomerId` is
     * the same lookup already done above, so no duplicate call.
     */
    if (customer.phone) {
      const needsLink =
        customer.phone !== (existing.phone || "") || !beforeSnapshot.customerId;

      if (needsLink) {
        const linkedId =
          newlyLinkedCustomerId ||
          (await ensureCustomerRecord({
            tenantId: user.tenantId,
            phone: customer.phone,
            name: customer.name,
            source: "walkin",
          }));

        if (linkedId && linkedId !== beforeSnapshot.customerId) {
          setParts.push(`"customerId"=$${index++}`);
          values.push(linkedId);
        }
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

    bookingSync.scheduledAt = scheduledAt;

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

  if (body.status !== undefined) {
    const requestedStatus = String(body.status || "")
      .trim()
      .toLowerCase();

    const { rows: statusTenantRows } = await db.query(
      `
        SELECT template, "orderStatusSettings"
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
      [user.tenantId],
    );

    const statusConfig = resolveOrderStatusSettings(statusTenantRows[0] || {});
    const statusKind = kindForMode(nextMode || beforeSnapshot.mode);
    const status =
      resolveTenantStatus(statusConfig, statusKind, requestedStatus) || null;

    if (!status) {
      return err("Invalid status", 400);
    }

    /*
     * Delivery statuses belong to delivery records. The edit screen only
     * offers them there, but the server is the authority: a stale client
     * or a hand-crafted request must not put a dine-in bill "in transit".
     */
    if (
      DELIVERY_ONLY_STATUSES.includes(canonicalStatusKey(status)) &&
      String(nextMode || beforeSnapshot.mode || "")
        .trim()
        .toLowerCase() !== "delivery"
    ) {
      return err("Delivery statuses only apply to delivery orders", 400);
    }

    /*
     * The settled rules above cover everything a terminal record can be
     * asked to do:
     *
     *   terminal → open        promoted to a full reset (implicitReset),
     *                          owner/manager only, audited as record_reset.
     *   terminal → terminal    completed ⇄ cancelled is an ordinary,
     *                          audited status change; the transition
     *                          machinery below cancels/re-issues the
     *                          invoice, restocks, refunds and claws back
     *                          exactly once per move.
     *   terminal → same        nothing moves.
     *
     * So apart from the explicit hardReset block, no extra gate is needed
     * here - a status edit on a settled record is no longer a silent
     * money-mover, it is either an honest transition or a promoted reset.
     */

    bookingSync.status = status;

    setParts.push(`"status"=$${index++}`);
    values.push(status);

    if (hardResetRequested) {
      /*
       * Its own event type, and not a `status_changed`.
       *
       * A reset is the only action in this route that hands money back,
       * rewinds a membership run, voids an invoice and puts stock back on
       * the shelf. Filing it as an ordinary status change is what made the
       * old dropdown-driven path invisible in the activity timeline - the
       * record's history said "status changed" while four other systems
       * moved.
       */
      events.push({
        eventType: "record_reset",
        summary: `Record reset to ${getStatusLabel(statusConfig, statusKind, status) || getOrderStatusLabel(status)} by ${user.role}`,
        detail: {
          before: beforeSnapshot.status || null,
          after: status,
          role: user.role || null,
          generalWalletRefunded: Math.max(
            0,
            Number(beforeSnapshot.walletApplied || 0) -
              Math.max(0, Number(beforeSnapshot.membershipWalletPaid || 0)),
          ),
          membershipCreditReturned: Math.max(
            0,
            Number(beforeSnapshot.membershipWalletPaid || 0),
          ),
        },
      });
    } else if (status !== String(beforeSnapshot.status || "").toLowerCase()) {
      events.push({
        eventType: "status_changed",
        summary: `Status changed to ${getStatusLabel(statusConfig, statusKind, status) || getOrderStatusLabel(status)}`,
        detail: {
          before: beforeSnapshot.status || null,
          after: status,
        },
      });
    }
  }

  /* -------------------------------------------------------
     DELIVERY TRACKING NOTE

     Free text the business attaches to a delivery so the customer can
     follow it - typically a courier tracking link. Held on the record so
     it is readable from the customer's order page long after any message
     about it has scrolled away. Capped so a pasted essay cannot bloat the
     row; trimmed to null so clearing the field actually clears it.
  ------------------------------------------------------- */

  if (body.trackingNote !== undefined) {
    const trackingNote =
      body.trackingNote === null
        ? null
        : String(body.trackingNote).trim().slice(0, 500) || null;

    setParts.push(`"trackingNote"=$${index++}`);
    values.push(trackingNote);

    if (trackingNote !== (beforeSnapshot.trackingNote || null)) {
      events.push({
        eventType: "note_changed",
        summary: trackingNote
          ? "Delivery tracking details updated"
          : "Delivery tracking details cleared",
        detail: {
          before: beforeSnapshot.trackingNote || null,
          after: trackingNote,
        },
      });
    }
  }

  /* -------------------------------------------------------
     PAYMENT
  ------------------------------------------------------- */

  const paymentChanged_fields = [];

  if (body.payments !== undefined) {
    const parsedPayments = normalizeOrderPayments(body.payments);

    if (!parsedPayments.ok) {
      return err(parsedPayments.error, 400);
    }

    const payments = parsedPayments.payments;
    const allocated = paymentsTotal(payments);
    const targetTotal = Number(
      recomputedTotal === null ? beforeSnapshot.total || 0 : recomputedTotal,
    );

    /*
     * A record may already carry wallet money (a pot draw) before this
     * write. The external rows then only need to cover what the pot has NOT
     * settled - e.g. new items added to a wallet-paid bill are collected on
     * cash / UPI / card. With no wallet money this is exactly the old
     * "rows must add up to the total" rule.
     */
    const walletCovered = Math.max(
      0,
      Number(beforeSnapshot.walletApplied || 0),
    );

    const externalTarget =
      Math.max(0, Math.round((targetTotal - walletCovered) * 100) / 100);

    if (payments.length && Math.abs(allocated - externalTarget) > 0.01) {
      return err("Payment rows must add up to the order total", 400);
    }

    if (
      payments.some((payment) => payment.method === "membership") &&
      !(beforeSnapshot.membershipId || membership?.membershipId)
    ) {
      return err("This customer has no membership to charge", 400);
    }

    /*
     * Membership credit is drawn once, when the record completes. A
     * completed bill therefore cannot record a membership payment now:
     * the draw has already happened (so this would mark money collected
     * that never moved) or the record was settled from another pot (so
     * the allowance was deliberately left alone). Either way the credit
     * cannot be spent from here.
     */
    if (
      String(beforeSnapshot.status || "").toLowerCase() === "completed" &&
      payments.some((payment) => payment.method === "membership")
    ) {
      return err(
        "Membership credit is settled when an order completes, so it can't be used on this bill now",
        400,
      );
    }

    setParts.push(`"payments"=$${index++}::jsonb`);
    values.push(JSON.stringify(payments));

    paymentChanged_fields.push("split");

    if (body.paymentAmount === undefined) {
      setParts.push(`"paymentAmount"=$${index++}`);
      values.push(externalPaymentsTotal(payments));
    }

    if (body.paymentStatus === undefined) {
      const nextStatus = payments.length ? "paid" : "unpaid";

      setParts.push(`"paymentStatus"=$${index++}`);
      values.push(nextStatus);
    }
  }

  /*
   * Which lines the money settled. Written by the register at the moment
   * a bill is collected; an item save never touches it, so adding lines or
   * raising a quantity afterwards leaves the earlier paid lines alone.
   */
  if (body.paidItems !== undefined) {
    const rawPaidItems = Array.isArray(body.paidItems) ? body.paidItems : [];
    const paidItems = rawPaidItems
      .map((entry) => ({
        key: String(entry?.key || "").trim().slice(0, 400),
        amount: Math.max(
          0,
          Math.round(Number(entry?.amount || 0) * 100) / 100,
        ),
      }))
      .filter((entry) => entry.key && entry.amount > 0)
      .slice(0, 200);

    setParts.push(`"paidItems"=$${index++}::jsonb`);
    values.push(JSON.stringify(paidItems));
  }

  if (body.paymentType !== undefined) {
    const nextType = String(body.paymentType || "").trim();

    if (nextType !== (beforeSnapshot.paymentType || "")) {
      paymentChanged_fields.push("type");
    }

    setParts.push(`"paymentType"=$${index++}`);
    values.push(nextType);
  }

  /* -------------------------------------------------------
     PAYMENT SOURCE - which pot settles this record
  ------------------------------------------------------- */

  if (body.paymentSource !== undefined) {
    const source = String(body.paymentSource || "")
      .trim()
      .toLowerCase();

    if (!PAYMENT_SOURCES.includes(source)) {
      return err("Invalid payment source", 400);
    }

    const current = normalizePaymentSource(beforeSnapshot.paymentSource);

    /*
     * Moving money back before re-pointing the source. "wallet" →
     * "external" while a general draw is live would otherwise leave the
     * record claiming to be cash-paid with cash still debited from the
     * customer, so the change is refused and the return is asked for
     * explicitly instead.
     *
     * The membership portion is never returned here: it belongs to the
     * membership run, and only the completion unwind returns that.
     */
    const generalPortion = Math.max(
      0,
      Number(beforeSnapshot.walletApplied || 0) -
        Number(beforeSnapshot.membershipWalletPaid || 0),
    );

    /*
     * Adding external money on top of a live wallet draw is not a
     * re-labelling: the wallet money stays applied (and is still read from
     * `walletApplied`), while new cash / UPI / card rows settle the extra
     * lines. The guard above exists to stop the wallet money being hidden,
     * which cannot happen when the same request also records the external
     * collection. A source flip with no external rows still needs the wallet
     * returned first.
     */
    const addingExternalPayment =
      body.payments !== undefined &&
      Array.isArray(body.payments) &&
      body.payments.length > 0;

    if (
      current === "wallet" &&
      source !== "wallet" &&
      generalPortion > 0 &&
      !addingExternalPayment
    ) {
      return err(
        "Return the wallet payment to this customer's balance before changing how this record is paid",
        400,
      );
    }

    if (source !== current) {
      setParts.push(`"paymentSource"=$${index++}`);
      values.push(source);

      paymentChanged_fields.push("source");
    }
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

    if (!["unpaid", "pending", "paid", "refunded"].includes(paymentStatus)) {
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
        paymentSource: body.paymentSource,
        payments: body.payments,
        before: {
          paymentType: beforeSnapshot.paymentType || "",
          paymentAmount: Number(beforeSnapshot.paymentAmount || 0),
          paymentStatus: beforeSnapshot.paymentStatus || "unpaid",
          paymentSource: normalizePaymentSource(beforeSnapshot.paymentSource),
          payments: beforeSnapshot.payments || [],
        },
      },
    });
  }

  /* -------------------------------------------------------
     WALLET PAYMENT (staff-initiated)

     Settles part or all of the bill from the customer's stored
     money at the counter. Kept out of `setParts` on purpose: it
     moves money and is committed in its own transaction by
     moveOrderWallet, not folded into the record UPDATE.

     `walletPot` names which balance is drawn: "membership" spends
     the member's allowance now, "wallet" (the default) spends their
     general balance. Both were previously reachable only one at a
     time - membership credit exclusively at completion - so the pot
     is explicit here rather than inferred from paymentSource.

     Refused alongside a status change. The settle and unwind paths
     both read walletApplied off the up-front snapshot, so a draw and
     a completion/cancellation in one request would either settle
     membership credit against a stale figure or refund less than was
     taken. Two requests, both correct.
  ------------------------------------------------------- */

  let walletResult = null;

  if (body.walletDraw !== undefined || body.walletReturn !== undefined) {
    if (body.walletDraw !== undefined && body.walletReturn !== undefined) {
      return err(
        "Take from wallet and return to wallet cannot be combined",
        400,
      );
    }

    const isReturn = body.walletReturn !== undefined;

    const pot =
      String(body.walletPot || "wallet")
        .trim()
        .toLowerCase() === "membership"
        ? "membership"
        : "wallet";

    /*
     * The run's unspent credit, so a general-wallet draw leaves room for
     * the draw that happens at completion instead of competing with it.
     * Zero for a non-member, which makes the cap the plain outstanding
     * balance as before.
     *
     * Not read for a membership draw: that pot caps itself against the
     * same figure inside the draw's own transaction, where reading it here
     * would be a pool read racing the spend it is meant to bound.
     */
    const membershipAllowance =
      pot === "membership" || !beforeSnapshot.membershipId
        ? 0
        : await getMembershipAllowance(beforeSnapshot.membershipId);

    if (
      body.status !== undefined &&
      String(body.status || "")
        .trim()
        .toLowerCase() !== String(beforeSnapshot.status || "").toLowerCase()
    ) {
      return err(
        "Change the status separately from taking wallet payment",
        400,
      );
    }

    if (String(beforeSnapshot.status || "").toLowerCase() === "cancelled") {
      return err("A cancelled record cannot take wallet payment", 400);
    }

    /*
     * WHICH POT THE RECORD IS SETTLED FROM, as the draw sees it.
     *
     * `beforeSnapshot.paymentSource` is not the answer when the request says
     * otherwise. It is the PRE-update snapshot, so it is always one step behind
     * an explicit `paymentSource` already pushed into the SET clause above -
     * and that one step is a deadlock rather than a cosmetic lag.
     *
     * The general-wallet cap in moveOrderWallet reserves
     * `drawsMembershipAtCompletion(source) ? min(total, allowance) : 0`. So on a
     * record whose saved method is membership, a general draw reserves the
     * whole bill and caps itself to zero, while an explicit
     * `paymentSource: "wallet"` sits unread in the same request. The owner is
     * told to switch to the wallet; they did; the switch is in the body; and
     * the draw is still refused. Nothing in the request can clear a
     * reservation the request is not allowed to see the end of.
     *
     * Reachable after a hard reset in particular: the reset zeroes the money
     * but leaves `paymentSource` alone (there is no "undecided" member in
     * PAYMENT_SOURCES, and "membership" is the default), so the record
     * re-opens with a live reservation over a bill it no longer owes.
     *
     * So the draw is told the source this request is about to persist. The
     * explicit-source auto-record further down already intends exactly this -
     * it just sits behind a refusal it could never get past.
     *
     * A MEMBERSHIP draw is the exception and is pinned to "membership". It is
     * drawing the very pot that reservation protects, so it must always see
     * itself as the settling source - a membership draw carrying
     * `paymentSource: "wallet"` would release its own reservation and then
     * overdraw the outstanding bill.
     *
     * `total` moves for a general draw too, and for the same class of reason.
     * Settling from the general wallet means the membership discount is
     * withdrawn, so this request re-prices the bill upward - but a draw that
     * capped against the DISCOUNTED total would take ₹47 of a ₹79 bill, write
     * `walletApplied` 47, and leave ₹32 owing on a record the owner was told
     * they had just settled. The cap has to be the same figure the order
     * UPDATE below is about to write, or the money and the record disagree.
     *
     * Null until the block above has run, which is why it falls back to the
     * snapshot: a plain draw that touches neither items nor consent still
     * prices itself against the stored total, exactly as before.
     */
    const walletOrderState = {
      ...beforeSnapshot,
      paymentSource: membershipDrawRequested
        ? "membership"
        : body.paymentSource !== undefined
          ? normalizePaymentSource(body.paymentSource)
          : normalizePaymentSource(beforeSnapshot.paymentSource),
      total:
        typeof recomputedTotal === "number"
          ? recomputedTotal
          : Number(beforeSnapshot.total || 0),
      membershipAllowance,
      ...(membershipDrawRequested
        ? {
            membershipId: membership?.membershipId || null,
            membershipPlanId: membership?.membershipPlanId || null,
            membershipApplied: membership?.membershipApplied === true,
          }
        : {}),
    };

    walletResult = await moveOrderWallet({
      db,
      orderId,
      tenantId: user.tenantId,
      customerId: beforeSnapshot.customerId,
      userId: user.userId,
      before: walletOrderState,
      type: isReturn ? "credit" : "debit",
      amount: isReturn ? body.walletReturn : body.walletDraw,
      pot,
    });

    if (!walletResult.ok) {
      return err(walletResult.error, walletResult.status || 400);
    }

    /*
     * A draw is a statement of fact about how the record was paid, so it
     * records the pot it came from.
     *
     * Without this the record keeps whatever `paymentSource` it had, and a
     * bill settled entirely from membership credit still reads as cash - which
     * is not a cosmetic mismatch. `drawsMembershipAtCompletion` keys off the
     * stored source, and the client's own reservation figure ("₹X of this
     * bill is still reserved for membership credit") is derived from it, so a
     * stale value makes the screen argue with the money.
     *
     * Only when the body did not say otherwise: an explicit `paymentSource`
     * was already pushed above, and pushing it twice would put two
     * assignments to the same column in one SET clause.
     */
    if (
      !isReturn &&
      body.paymentSource === undefined &&
      walletResult.pot &&
      walletResult.pot !== normalizePaymentSource(beforeSnapshot.paymentSource)
    ) {
      setParts.push(`"paymentSource"=$${index++}`);
      values.push(walletResult.pot);

      paymentChanged_fields.push("source");
    }

    events.push({
      eventType: "payment_changed",
      summary: isReturn
        ? `Returned to wallet ₹${walletResult.moved.toLocaleString("en-IN")}`
        : walletResult.pot === "membership"
          ? `Paid from membership wallet ₹${walletResult.moved.toLocaleString("en-IN")}`
          : `Paid from wallet ₹${walletResult.moved.toLocaleString("en-IN")}`,
      detail: {
        wallet: isReturn ? "returned" : "drawn",
        pot: walletResult.pot,
        requested: Number(isReturn ? body.walletReturn : body.walletDraw),
        moved: walletResult.moved,
        clamped: walletResult.clamped,
        walletApplied: walletResult.walletApplied,
        balanceAfter: walletResult.balanceAfter,
      },
    });

    /*
     * AUTO PAID STATUS.
     *
     * Staff pressing "pay from wallet" or "pay from membership wallet" has
     * answered the only question paymentStatus exists to answer, so the
     * record is not left reading unpaid while its own figures say the bill
     * is covered - and, just as importantly, is not left reading paid after
     * a partial draw.
     *
     * Derived from the record's post-draw state rather than from what was
     * requested, because the server may have moved less than asked: the
     * draw is capped at the outstanding bill and at the pot's balance.
     *
     * `walletApplied` is the running total the bill reduces against, and
     * `total` is already net of the membership discount, so the two are
     * directly comparable. A credit can never settle a bill - only a
     * return makes the record underpaid again, which is handled by the
     * same derivation on that request.
     */
    const settledTotal = Math.max(0, Number(beforeSnapshot.total || 0));

    const settledApplied = Math.max(
      0,
      Number(walletResult.walletApplied ?? beforeSnapshot.walletApplied ?? 0),
    );

    const settledDue = Math.max(0, settledTotal - settledApplied);

    const settledStatus = settledDue <= 0 ? "paid" : "unpaid";

    /*
     * paymentAmount is deliberately left alone. It is the external rail's
     * figure - the typed-in Cash/UPI/Card amount on the record - and a
     * draw against a stored balance is not money that changed hands at the
     * counter, so folding it in here would make the two rails
     * indistinguishable on the bill.
     */
    if (settledStatus !== String(beforeSnapshot.paymentStatus || "unpaid")) {
      setParts.push(`"paymentStatus"=$${index++}`);
      values.push(settledStatus);

      events.push({
        eventType: "payment_changed",
        summary: `Payment marked ${settledStatus}`,
        detail: {
          before: beforeSnapshot.paymentStatus || "unpaid",
          after: settledStatus,
          outstanding: settledDue,
          derived: true,
        },
      });
    }
  }

  /* -------------------------------------------------------
     ASSIGNED STAFF
  ------------------------------------------------------- */

  if (body.assignedStaffId !== undefined) {
    const requestedStaffId = body.assignedStaffId
      ? String(body.assignedStaffId)
      : "";

    if (!["owner", "manager", "super_admin"].includes(user.role)) {
      return err("Only the owner or a manager can assign staff", 403);
    }

    /*
     * Resolved by the shared helper (see lib/assign-staff.js): the
     * person asked for while they are still an active user of this
     * tenant, the OWNER if that id no longer resolves (deleted or
     * deactivated staff), and the OWNER by default while the tenant has
     * no staff yet.
     *
     * It used to validate against `role IN ('staff', 'manager')` and
     * fail the entire save with "Staff member not found" - which is what
     * a booking made by a business with no staff always hit, because
     * that booking carries the OWNER and the owner is not in that list.
     * The save was refused with an error the tenant could not act on:
     * there was no staff member to pick instead.
     */
    const staffId = await resolveAssignedStaffId({
      tenantId: user.tenantId,
      requestedId: requestedStaffId,
    });

    bookingSync.assignedStaffId = staffId;

    setParts.push(`"assignedStaffId"=$${index++}`);
    values.push(staffId);

    if (staffId !== (beforeSnapshot.assignedStaffId || null)) {
      const assignedSummary = !staffId
        ? "Staff assignment removed"
        : staffId === requestedStaffId
          ? "Staff member assigned"
          : requestedStaffId
            ? "Owner assigned (requested staff not found)"
            : "Owner assigned (no staff yet)";

      events.push({
        eventType: "staff_changed",
        summary: assignedSummary,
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
        summary: nextOutletId
          ? "Assigned to a different outlet"
          : "Outlet removed",
        detail: {
          before: beforeSnapshot.outletId || null,
          after: nextOutletId,
        },
      });
    }
  }

  /* -------------------------------------------------------
     RESOURCES (optional, bookings; one booking may use many)
  ------------------------------------------------------- */

  if (
    body.resourceIds !== undefined ||
    body.resourceId !== undefined ||
    body.resourceQuantities !== undefined
  ) {
    /*
     * Already validated and capped by `applyResourcePricing` above; using
     * its selections here keeps the register's per-resource counts in sync
     * with the bill and the booking_resources rows.
     */
    const nextResourceIds = resourcePricing.resourceIds || [];
    const nextResourceQuantities = resourcePricing.resourceQuantities || {};
    const nextResourceId = nextResourceIds[0] || null;

    setParts.push(`"resourceId"=$${index++}`);
    values.push(nextResourceId);

    /*
     * Keep the reservation layer in sync. Legacy booking-like orders may
     * not have a booking row yet; create one now so extra resources are
     * not lost on the next startup backfill.
     */
    let nextBookingId = bookingRecordId;

    if (nextBookingId) {
      await setBookingResources(db, {
        tenantId: user.tenantId,
        bookingId: nextBookingId,
        resourceIds: nextResourceIds,
        resourceQuantities: nextResourceQuantities,
      });

      await db.query(
        `
          UPDATE bookings
          SET "resourceId" = $1, "updatedAt" = $2
          WHERE id = $3 AND "tenantId" = $4
        `,
        [
          nextResourceId,
          new Date().toISOString(),
          nextBookingId,
          user.tenantId,
        ],
      );
    } else if (isBookingMode(beforeSnapshot.mode)) {
      nextBookingId = `booking_${orderId}`;

      await createBooking(db, {
        id: nextBookingId,
        tenantId: user.tenantId,
        customerId: beforeSnapshot.customerId,
        customer: beforeSnapshot.customer,
        resourceId: nextResourceId,
        resourceIds: nextResourceIds,
        resourceQuantities: nextResourceQuantities,
        assignedStaffId: beforeSnapshot.assignedStaffId,
        scheduledAt: beforeSnapshot.scheduledAt,
        status: beforeSnapshot.status,
        source: "manual",
        bookingType: normalizeBookingType(beforeSnapshot.mode) || "booking",
        notes: beforeSnapshot.notes,
        createdBy: user.userId,
      });

      setParts.push(`"bookingId"=$${index++}`);
      values.push(nextBookingId);
    }

    bookingRecordId = nextBookingId;

    const beforeResourceIds = normalizeResourceIds([beforeSnapshot.resourceId]);

    if (nextResourceIds.join(",") !== beforeResourceIds.join(",")) {
      events.push({
        eventType: "resource_changed",
        summary: nextResourceIds.length
          ? nextResourceIds.length > 1
            ? `Booking assigned to ${nextResourceIds.length} resources`
            : "Booking assigned to a table / spot"
          : "Resources removed from booking",
        detail: {
          before: beforeResourceIds,
          after: nextResourceIds,
        },
      });
    }
  }

  /*
   * A wallet-only request has already committed its transaction by the
   * time we get here, so it must not fall through to "Nothing to update"
   * - the money is gone and the order is updated, this is a success.
   */
  if (!setParts.length && !walletResult) {
    return err("Nothing to update", 400);
  }

  /*
   * membershipId from the up-front snapshot so a cancellation can
   * reverse the recorded benefit.
   */
  const before = beforeSnapshot;

  const membershipRunId = before.membershipId || null;

  if (setParts.length) {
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
  }

  /*
   * Mirror the order's schedule, assignment and status onto its booking.
   * The resource cards and the resource booking panel read the booking
   * layer, so a cancelled or rescheduled order must free/move the resource
   * immediately - not on the next process restart.
   */
  if (bookingRecordId && Object.keys(bookingSync).length > 0) {
    const bookingFields = [];
    const bookingValues = [];

    for (const [column, value] of Object.entries(bookingSync)) {
      bookingFields.push(`"${column}"=$${bookingValues.length + 1}`);
      bookingValues.push(value);
    }

    bookingFields.push(`"updatedAt"=$${bookingValues.length + 1}`);
    bookingValues.push(new Date().toISOString());

    await db.query(
      `
        UPDATE bookings
        SET ${bookingFields.join(", ")}
        WHERE id=$${bookingValues.length + 1}
          AND "tenantId"=$${bookingValues.length + 2}
      `,
      [...bookingValues, bookingRecordId, user.tenantId],
    );
  }

  /* =========================================================
     WALLET / LOYALTY SIDE EFFECTS ON STATUS TRANSITIONS
  ========================================================= */

  const prevStatus = before.status;

  const nextStatus = body.status;

  const statusChanged =
    body.status !== undefined &&
    String(body.status).toLowerCase() !== String(prevStatus).toLowerCase();

  const normalizedNext = String(nextStatus || "").toLowerCase();

  const wasCompleted = String(prevStatus).toLowerCase() === "completed";

  const nowCompleted = normalizedNext === "completed";

  const nowCancelled = normalizedNext === "cancelled";

  /*
   * A reset has to unwind even when the status does not MOVE.
   *
   * The usual reset is completed → pending, which moves. But the commonest
   * mistake on this screen is a payment taken and then found to be wrong -
   * the wallet draw commits server-side the moment it is pressed, while the
   * completion that follows it is a separate save. Resetting in that gap asks
   * for "pending → pending", which is not a transition, so every reversal
   * below would be skipped and the money would stay gone while the screen
   * said the record was untouched.
   *
   * Gated on money actually being out, so an ordinary reset of a record
   * nobody paid for doesn't try to unwind anything.
   */
  const resetUnwindsMoney =
    hardResetRequested && Number(before.walletApplied || 0) > 0;

  if (statusChanged || resetUnwindsMoney) {
    /*
     * Completion effects run when an order BECOMES completed.
     *
     * This used to be gated on `isTerminalNow && !wasTerminal`, which
     * made completed → cancelled a silent no-op: both states counted as
     * terminal, so a completed order that was later cancelled had its
     * wallet payment, membership draw and points neither reversed nor
     * clawed. The membership credit is now settled on entry to
     * completed and unwound on leaving it, so each transition is
     * handled explicitly instead of being inferred from "terminality".
     */
    if (nowCompleted && !wasCompleted) {
      const customerId = before.customerId;

      const hasWallet = customerId
        ? await tenantHasWallet(user.tenantId)
        : false;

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
     * INVOICES - tracked separately from wallet refunds.
     *
     * Completed → issue (idempotent; re-activates a previously
     * cancelled invoice if the order was re-completed).
     * Cancelled → mark the invoice cancelled (runs on ANY entry into
     * cancelled, including completed → cancelled, since a cancelled
     * order must not keep a live invoice).
     */
    if (normalizedNext === "completed") {
      /*
       * MEMBERSHIP - settle the member's credit on completion, not at
       * creation, so a pending order never eats into the allowance.
       *
       * The DISCOUNT was computed and stored at creation
       * (membershipDiscount / membershipId) and already reduced the
       * stored total, so the bill on this order is
       *
       *   finalPayable = total − membershipDiscount
       *
       * and the DISCOUNT is not what the member's wallet pays. It is
       * `total` (already net of the discount) that the membership
       * allowance covers, capped by whatever is left of the run. The
       * amount actually drawn is written back to the order as
       * membershipWalletPaid and folded into walletApplied, so the bill
       * and the "Paid from membership wallet" line agree.
       *
       * Idempotent: a usage row already recorded for this orderId
       * (e.g. created before deferral, or a PATCH race) is skipped.
       * Best-effort - never blocks completion.
       *
       * Gated on paymentSource: a record set to "wallet" or "external"
       * must not have its allowance silently consumed, which is exactly
       * what happened before paymentSource existed - a member paying
       * cash at the counter still lost credit.
       */
      if (
        drawsMembershipAtCompletion(before.paymentSource) &&
        before.membershipId &&
        Number(before.membershipDiscount || 0) > 0
      ) {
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
            const settlement = await recordMembershipUsage({
              tenantId: user.tenantId,
              membershipId: before.membershipId,
              customerId: before.customerId,
              planId: before.membershipPlanId || null,
              orderId,
              type: before.mode === "booking" ? "booking" : "order",
              itemsUsed: normalizeOrderItems(before.items).map((item) => ({
                productId: String(item.productId || item.id || ""),
                name: item.name || "",
                qty: item.qty,
                /*
                 * Read from the NORMALIZED line: a booking stored before
                 * the booking route wrote canonical lines carries
                 * `price`, not `unitPrice`, and this used to record the
                 * member's usage as ₹0 against a ₹499 service.
                 */
                amount: item.unitPrice * item.qty,
              })),
              discountAmount: Number(before.membershipDiscount || 0),
              walletUsed: 0,
              totalAmount: Number(before.total || 0),
            });

            const drawn = Math.max(0, Number(settlement?.balanceDraw || 0));

            if (drawn > 0) {
              /*
               * walletApplied is the running total the bill reduces
               * against, so a general-wallet payment made at checkout
               * stays in it and the credit draw goes on top.
               * membershipWalletPaid records just this draw, which is
               * what lets the refund route the credit back to the
               * membership instead of to the general wallet.
               */
              await db.query(
                `
                  UPDATE orders
                  SET
                    "walletApplied" = "walletApplied" + $2,
                    "membershipWalletPaid" = $2
                  WHERE id = $1 AND "tenantId" = $3
                `,
                [orderId, drawn, user.tenantId],
              );
            }
          }
        } catch (membershipError) {
          console.error(
            "Membership usage recording failed on completion:",
            membershipError,
          );
        }
      }

      /*
       * Re-completing an order that had been cancelled: the earlier
       * refund was already processed, so clear the flag. Without this
       * the settle/return cycle below would refund once and then never
       * again on the next cancellation.
       */
      if (before.refundProcessed) {
        await db.query(
          `
            UPDATE orders
            SET "refundProcessed" = false
            WHERE id = $1 AND "tenantId" = $2
          `,
          [orderId, user.tenantId],
        );
      }

      try {
        await createInvoiceForOrder(user.tenantId, orderId);
      } catch (invoiceError) {
        console.error("Invoice creation failed:", invoiceError);
      }

      /*
       * INVENTORY - deduct stock for order items linked to an
       * inventory item (best-effort; never blocks completion).
       */
      try {
        await deductStockForOrder(user.tenantId, orderId, before.items);
      } catch (stockError) {
        console.error("Stock deduction failed:", stockError);
      }

      try {
        await deductProductStockForOrder(user.tenantId, orderId);
      } catch (stockError) {
        console.error("Product stock deduction failed:", stockError);
      }

      /*
       * COUPON REWARDS - when this completing order/booking is the
       * redeemer customer's first qualifying one, credit both sides of
       * the coupon into their customer wallets.
       *
       * Best-effort like invoice and inventory: a wallet write must never
       * stop an order completing. The payout is idempotent and keyed off
       * the order row, so re-completing retries only what is still owed.
       *
       * Bookings are order rows with a booking mode, so this one hook
       * covers orders and bookings together.
       */
      try {
        await processCouponRewardForOrder(user.tenantId, orderId);
      } catch (couponError) {
        console.error("Coupon reward failed:", couponError);
      }

      /*
       * COMPLETION SETTLES THE BILL.
       *
       * Marking a record completed is its own statement that the sale is
       * done, so whatever still owes on it is taken as collected at the
       * counter - the record reads paid and its due reads zero. Left alone,
       * flipping the status charged nothing and the screen kept showing an
       * outstanding amount on a record that was already closed out.
       *
       * Runs AFTER the membership draw so a settled member bill (draw
       * already covered the total) is untouched: outstanding re-reads the
       * row fresh here, catching the draw that just landed in the database.
       * A short allowance leaves the remainder collected externally, exactly
       * how a member paying cash for the rest would read.
       */
      try {
        const { rows: settledRows } = await db.query(
          `
            SELECT
              "paymentStatus",
              "paymentAmount",
              "walletApplied",
              "paymentSource",
              total
            FROM orders
            WHERE id = $1 AND "tenantId" = $2
          `,
          [orderId, user.tenantId],
        );

        const settledNow = settledRows[0];

        if (settledNow) {
          const due = Math.max(
            0,
            Math.round(
              (Number(settledNow.total || 0) - orderPaidTotal(settledNow)) *
                100,
            ) / 100,
          );

          if (due > 0.005) {
            await db.query(
              `
                UPDATE orders
                SET
                  "paymentAmount" = $1,
                  "paymentStatus" = 'paid',
                  "paymentSource" = 'external'
                WHERE id = $2 AND "tenantId" = $3
              `,
              [
                Number(settledNow.paymentAmount || 0) + due,
                orderId,
                user.tenantId,
              ],
            );

            events.push({
              eventType: "payment_changed",
              summary: `Bill collected on completion (₹${Number(
                due.toFixed(2),
              )})`,
              detail: {
                amount: due,
                status: "paid",
                reason: "completed",
              },
            });
          }
        }
      } catch (settleError) {
        console.error("Completion settle failed:", settleError);
      }
    }

    /*
     * INVOICE + INVENTORY - undone on EVERY exit from completed, not just
     * on the way to cancelled.
     *
     * These two used to hang off `nowCancelled` alone, so a completed order
     * reset back to pending kept a live invoice and left its stock deducted:
     * the record said "nothing has happened yet" while the invoice said money
     * was owed and the shelf said the goods were gone. A reset has to put
     * those back too, or the record is only superficially pending.
     *
     * `nowCancelled` only, once - a completed → cancelled transition is
     * both, and the helpers are idempotent but the log noise is not worth it.
     */
    if (nowCancelled || wasCompleted) {
      try {
        await cancelInvoiceForOrder(user.tenantId, orderId);
      } catch (invoiceError) {
        console.error("Invoice cancellation failed:", invoiceError);
      }

      /*
       * INVENTORY - put 'sale' stock back (idempotent; safe on any exit).
       */
      try {
        await restoreStockForOrder(user.tenantId, orderId);
      } catch (stockError) {
        console.error("Stock restore failed:", stockError);
      }

      try {
        await restoreProductStockForOrder(user.tenantId, orderId);
      } catch (stockError) {
        console.error("Product stock restore failed:", stockError);
      }
    }

    /*
     * REFUNDS / REVERSALS - return everything the order took.
     *
     * Runs on ANY exit from completed (including → cancelled, and
     * → pending) as well as on cancelling an order that never
     * completed, so each case unwinds exactly once:
     *
     *   completed → completed   nothing (statusChanged is false)
     *   → completed             settle above, and clear refundProcessed
     *   completed → anything    unwind here
     *   anything → cancelled    unwind here
     *
     * Two pots, which must not be confused:
     *
     *   general wallet - debited at checkout. Refunded here as
     *     walletApplied − membershipWalletPaid.
     *   membership allowance - drawn at completion. reverseMembershipUsage
     *     returns it to the run and unwinds the run's counters;
     *     membershipWalletPaid is the amount it drew.
     *
     * Refunding the membership draw into the general wallet would hand
     * the customer spendable cash the membership never funded, so this
     * split is not cosmetic.
     *
     * Guarded by "refundProcessed" so toggling in and out of a state
     * never double-refunds. Best-effort - never blocks the status change.
     */
    if (
      (nowCancelled || wasCompleted || resetUnwindsMoney) &&
      !before.refundProcessed
    ) {
      try {
        const cancelCustomerId = before.customerId;

        const cancelHasWallet = cancelCustomerId
          ? await tenantHasWallet(user.tenantId)
          : false;

        const membershipDraw = Math.max(
          0,
          Number(before.membershipWalletPaid || 0),
        );

        const generalWalletPaid = Math.max(
          0,
          Number(before.walletApplied || 0) - membershipDraw,
        );

        if (generalWalletPaid > 0 && cancelHasWallet) {
          await applyWalletTransaction({
            tenantId: user.tenantId,
            customerId: cancelCustomerId,
            type: "credit",
            amount: generalWalletPaid,
            reason: hardResetRequested
              ? "Refund - record reset"
              : "Refund - order cancelled",
            orderId,
            createdBy: user.userId || null,
          });
        }

        if (membershipRunId) {
          await reverseMembershipUsage(user.tenantId, orderId);
        }

        /*
         * LIFETIME SPEND - given back with everything else.
         *
         * Completion grows `customers.lifetimeSpend` by the full total, and
         * that number is not a running total of what the customer still
         * holds: it feeds `resolveMembershipTier`, so a reset that left it
         * inflated would keep the customer at a tier their real spend no
         * longer earns - permanently, and invisibly.
         *
         * `pointsEarned > 0` is the evidence that this completion actually
         * ran the growth, and the same `refundProcessed` guard covers the
         * case, so the two cannot drift apart.
         */
        if (
          cancelHasWallet &&
          Number(before.pointsEarned || 0) > 0 &&
          Number(before.total || 0) > 0
        ) {
          await db.query(
            `
              UPDATE customers
              SET "lifetimeSpend" = GREATEST(0, "lifetimeSpend" - $1)
              WHERE id = $2 AND "tenantId" = $3
            `,
            [Number(before.total || 0), cancelCustomerId, user.tenantId],
          );

          await syncCustomerMembershipTier(user.tenantId, cancelCustomerId);
        }

        /*
         * Clear the recorded draw: a later re-completion settles fresh,
         * and a second exit from completed has nothing left to return.
         * walletApplied keeps the general-wallet figure on its own once
         * the membership portion has been given back.
         */
        if (membershipDraw > 0) {
          await db.query(
            `
              UPDATE orders
              SET
                "membershipWalletPaid" = 0,
                "walletApplied" = GREATEST(0, "walletApplied" - $2)
              WHERE id = $1 AND "tenantId" = $3
            `,
            [orderId, membershipDraw, user.tenantId],
          );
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

    /*
     * A RESET goes further than a cancellation: it puts the record back to
     * an open status, so nothing on it may still say a payment happened.
     * Cancelling deliberately KEEPS `walletApplied` - the record is a record
     * of a sale that was taken and given back, and the credit is visible on
     * the wallet ledger. An open record cannot be read that way: with
     * `walletApplied` left in place the bill still totals zero, the client
     * immediately marks it completed again, and completing it a second time
     * draws the membership credit AGAIN against a usage row that was just
     * deleted. The record re-settles itself the moment it is re-opened, and
     * the customer is charged twice for one order.
     *
     * `refundProcessed` goes back to false as well: the record is open, so
     * if it is paid off again and reset again, that second reset must be
     * able to unwind too.
     *
     * Deliberately NOT inline with the refund block above: that one is
     * guarded by `!before.refundProcessed`, and a record already refunded
     * once (cancelled, then re-opened, still unpaid) would skip the block
     * and keep its stale "paid" money columns forever - the screen said
     * pending while the payment said settled.
     */
    if (hardResetRequested) {
      await db.query(
        `
          UPDATE orders
          SET
            "walletApplied" = 0,
            "membershipWalletPaid" = 0,
            "pointsEarned" = 0,
            "pointsRedeemed" = 0,
            "refundProcessed" = false,
            "paymentAmount" = 0,
            "paymentStatus" = 'unpaid',
            "paidItems" = NULL
          WHERE id = $1 AND "tenantId" = $2
        `,
        [orderId, user.tenantId],
      );
    }

    /*
     * CANCELLATION UNCHARGES THE BILL.
     *
     * The wallet pots above were refunded into the wallet; the externally
     * recorded figure is money the counter holds, and the collected amount
     * column shall not stay on the record saying "the customer owes nothing
     * and the sale carried 240 rupees that never came back" without any
     * statement about what happened to it. So an entry into cancelled reads
     * as a RETURN of what the record took, and the columns change:
     *
     *   status     -> refunded
     *   amount       -> 0 (the money went back)
     *
     * Every screen then reads the cancelled record as Refunded, the same
     * way a completed record reads Paid - the status ITSELF carrying the
     * payment statement, instead of leaving stale collected figures
     * under a record that no longer stands.
     */
    if (
      nowCancelled &&
      String(prevStatus).toLowerCase() !== "cancelled" &&
      Number(before.paymentAmount || 0) > 0
    ) {
      await db.query(
        `
          UPDATE orders
          SET
            "paymentAmount" = 0,
            "paymentStatus" = 'refunded',
            "paidItems" = NULL
          WHERE id = $1 AND "tenantId" = $2
        `,
        [orderId, user.tenantId],
      );

      events.push({
        eventType: "payment_changed",
        summary: `Bill returned on cancellation (₹${Number(before.paymentAmount).toFixed(2)})`,
        detail: {
          amount: Number(before.paymentAmount),
          status: "refunded",
          reason: "cancelled",
        },
      });
    }

    /*
     * COUPON BONUS CLAWBACK
     *
     * The redeemer customer is credited their bonus the moment a code binds,
     * which is what lets them spend it on this very order. If the order is
     * cancelled that bonus has to go back, or every signup is worth a free
     * bonus to the tenant.
     *
     * Deliberately a separate block from the refund above, and NOT gated on
     * "refundProcessed". Two reasons:
     *
     *   - it has its own idempotency (`redeemerClawbackedAt`), so it must not
     *     inherit a flag that belongs to a different movement. An order that
     *     completed, refunded, was re-completed and then cancelled would skip
     *     the whole refund block, and the bonus would survive.
     *
     *   - the rules in evaluateClawback decide whether this cancellation
     *     actually matters. A coupon that already qualified keeps its
     *     bonus even if an unrelated later order is cancelled.
     *
     * Best-effort, like every other effect here: a failed clawback is logged
     * and must not block the status change the tenant actually asked for.
     */
    if (nowCancelled || wasCompleted) {
      try {
        const clawbackCustomerId = before.customerId;

        if (clawbackCustomerId) {
          await clawbackRedeemerBonus({
            tenantId: user.tenantId,
            customerId: clawbackCustomerId,
            orderId,
          });
        }
      } catch (clawbackError) {
        console.error("Coupon clawback failed:", clawbackError);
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

  /*
   * Normalized before it is handed back: this response re-seeds the edit
   * screen's drafts, so a raw legacy item list coming back here would put
   * the ₹0 subtotal on screen again - and re-arm every rule that reads it
   * - even though the write itself was correct.
   */
  const updatedOrder = orderRows[0]
    ? { ...orderRows[0], items: normalizeOrderItems(orderRows[0].items) }
    : null;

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
      title: `${
        updatedOrder.customer?.name || "Walk-in"
      } · ₹${paidDelta.toFixed(0)} collected on order #${ref}`,
      body: `₹${Number(updatedOrder.total || 0).toFixed(0)} bill`,
      link: `/business/orders?view=pos&orderId=${orderId}`,
      meta: {
        customer: updatedOrder.customer?.name || "Walk-in",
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
