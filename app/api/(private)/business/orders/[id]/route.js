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
import {
  createInvoiceForOrder,
  cancelInvoiceForOrder,
} from "@/lib/invoices";
import {
  deductStockForOrder,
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
import { moveOrderWallet } from "@/lib/order-wallet";
import {
  processReferralRewardForOrder,
  clawbackReferredBonus,
} from "@/lib/referrals";
import { ALLOWED_STATUSES } from "@/lib/order-status";
import {
  PAYMENT_SOURCES,
  DEFAULT_PAYMENT_SOURCE,
  normalizePaymentSource,
  drawsMembershipAtCompletion,
} from "@/lib/payment-source";
import { getMembershipAllowance } from "@/lib/membership";

/*
 * An order gets exactly one invoice (unique index on invoices."orderId"),
 * created automatically when the order is completed. Selected as a LATERAL
 * so the unqualified column list below stays valid — the aliases here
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
    "membershipWalletPaid",
    "pointsRedeemed",
    "pointsEarned",
    "discount",
    "assignedStaffId",
    "membershipApplied",
    "membershipItems",
    "membershipEligibleAmount",
    "membershipDiscount",
    "membershipPlanId",
    "membershipId",
    "deliveryFee",
    "paymentSource",
    "createdAt",
    inv."invoiceId",
    inv."invoiceNumber",
    inv."invoiceStatus"
  FROM orders${INVOICE_JOIN}
`;

/** Normalise a client item list: trimmed names, whole qty >= 1, non-negative prices. */
function normalizeOrderItems(items) {
  return items.map((item) => ({
    ...item,
    name: String(item.name || "").trim(),
    qty: Math.max(1, Math.floor(Number(item.qty || 1))),
    unitPrice: Math.max(0, Number(item.unitPrice || 0)),
  }));
}

/** Line subtotal for a normalised item list. */
function itemsSubtotal(items) {
  return items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
}

/**
 * Re-derive the membership discount for an edited item set.
 *
 * The discount is scope-aware — plan scope, per-item usage limits and the
 * shared-run cap are all resolved server-side — so the browser can only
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
 * Returns the full membership set — including membershipId /
 * membershipPlanId, which completion keys off to settle the credit — so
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
 * PATCH /api/business/orders/:id — tenant edits an order/booking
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
        "refundProcessed",
        "paymentType",
        "paymentAmount",
        "paymentStatus",
        "paymentSource",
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
     EFFECTIVE CUSTOMER (resolved before anything reads it)

     The membership needs a *linked* member, and the link is derived
     from the phone on the record. Resolving it here — before the
     preview, the consent guards and the recompute — is what lets the
     owner link a member and apply their discount in the SAME save.

     Reading the pre-edit `customerId` instead rejected exactly that
     flow ("Link a customer to this record before using a membership")
     while the edit screen happily offered the toggle, because the
     linking that the same request performs happens further down.

     Also backfills records that already carry a phone but a NULL
     `customerId` (walk-ins, legacy rows). Their phone never
     "changes", so the relink below used to leave them unlinkable
     forever — and the membership permanently unreachable.
  ------------------------------------------------------- */

  const incomingPhone = String(body.customer?.phone ?? "").trim();
  const storedPhone = String(beforeSnapshot.customer?.phone ?? "").trim();
  const requestedPhone = incomingPhone || storedPhone;

  let effectiveCustomerId = beforeSnapshot.customerId || null;
  let newlyLinkedCustomerId = null;

  if (!effectiveCustomerId && requestedPhone) {
    newlyLinkedCustomerId = await ensureCustomerRecord({
      tenantId: user.tenantId,
      phone: requestedPhone,
      name:
        body.customer?.name || beforeSnapshot.customer?.name || null,
      source: "walkin",
    });

    effectiveCustomerId = newlyLinkedCustomerId || null;
  }

  /* -------------------------------------------------------
     PREVIEW (no writes)

     The POS recalculates the membership discount while the business
     edits items, so the "Membership discount" row is not frozen until
     the next save. Deliberately placed before any write: the preview
     runs the same recompute as the real edit below and returns early
     without persisting a thing.
  ------------------------------------------------------- */

  if (body.preview === true) {
    if (!Array.isArray(body.items)) {
      return err("Items are required for a preview", 400);
    }

    const previewItems = normalizeOrderItems(body.items);

    const subtotal = itemsSubtotal(previewItems);

    const deliveryFee = Number(beforeSnapshot.deliveryFee || 0);

    const membership = await recomputeMembership({
      tenantId: user.tenantId,
      order: beforeSnapshot,
      customerId: effectiveCustomerId,
      items: previewItems,
      applyMembership: body.applyMembership === true,
    });

    return json({
      ok: true,
      preview: {
        subtotal,
        deliveryFee,
        total: Math.max(0, subtotal + deliveryFee - membership.membershipDiscount),
        membershipApplied: membership.membershipApplied,
        membershipDiscount: membership.membershipDiscount,
        membershipItems: membership.membershipItems,
        membershipEligibleAmount: membership.membershipEligibleAmount,
        recomputed: membership.recomputed,
      },
    });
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
   * membership error the owner never asked for — including plain status
   * and payment updates.
   */
  const consentChanged =
    consentProvided &&
    (beforeSnapshot.membershipApplied === true) !== (body.applyMembership === true);

  if (consentChanged) {
    /*
     * The status this save PRODUCES, not the one it inherited — otherwise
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

  if (itemsProvided || consentProvided) {
    const beforeItems = Array.isArray(beforeSnapshot.items) ? beforeSnapshot.items : [];

    const normalizedItems = itemsProvided
      ? normalizeOrderItems(body.items)
      : beforeItems;

    const subtotal = itemsSubtotal(normalizedItems);

    // Keep the current delivery fee so the total stays consistent.
    const deliveryFee = Number(beforeSnapshot.deliveryFee || 0);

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
     * move the number. The stored total convention still holds —
     * total = subtotal + deliveryFee − membershipDiscount.
     *
     * Recomputed only when the lines actually moved or the owner
     * flipped the toggle: a save that touches just the payment fields
     * must not quietly shrink the total because the member's balance
     * happened to change elsewhere in between.
     */
    const membership = await recomputeMembership({
      tenantId: user.tenantId,
      order: beforeSnapshot,
      customerId: effectiveCustomerId,
      items: normalizedItems,
      applyMembership: consentProvided
        ? body.applyMembership === true
        : beforeSnapshot.membershipApplied === true,
      recompute: itemsChanged || consentChanged,
    });

    const membershipDiscount = membership.membershipDiscount;

    const total = Math.max(0, subtotal + deliveryFee - membershipDiscount);

    if (itemsProvided) {
      setParts.push(`"items"=$${index++}::jsonb`);
      values.push(JSON.stringify(normalizedItems));
    }

    setParts.push(`"subtotal"=$${index++}`);
    values.push(subtotal);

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
       * would grant the benefit and never draw the allowance —
       * and withdrawing one must clear it so nothing settles.
       */
      setParts.push(`"membershipPlanId"=$${index++}`);
      values.push(membership.membershipPlanId);

      setParts.push(`"membershipId"=$${index++}`);
      values.push(membership.membershipId);
    }

    if (consentChanged) {
      const applied = body.applyMembership === true;

      events.push({
        eventType: "membership_changed",
        summary: applied
          ? `Membership discount applied (−${Math.round(membershipDiscount)})`
          : "Membership discount removed",
        detail: {
          before: beforeSnapshot.membershipApplied === true,
          after: applied,
          membershipDiscount,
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
     *
     * A record that carries a phone but no `customerId` is linked too:
     * its phone never "changes", so the change-only condition left
     * walk-ins and legacy rows permanently unlinkable — and the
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

  /* -------------------------------------------------------
     PAYMENT SOURCE — which pot settles this record
  ------------------------------------------------------- */

  if (body.paymentSource !== undefined) {
    const source = String(body.paymentSource || "").trim().toLowerCase();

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

    if (
      current === "wallet" &&
      source !== "wallet" &&
      generalPortion > 0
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
        paymentSource: body.paymentSource,
        before: {
          paymentType: beforeSnapshot.paymentType || "",
          paymentAmount: Number(beforeSnapshot.paymentAmount || 0),
          paymentStatus: beforeSnapshot.paymentStatus || "unpaid",
          paymentSource: normalizePaymentSource(beforeSnapshot.paymentSource),
        },
      },
    });
  }

  /* -------------------------------------------------------
     WALLET PAYMENT (staff-initiated)

     Settles part or all of the bill from the customer's stored
     balance at the counter. Kept out of `setParts` on purpose: it
     moves money and is committed in its own transaction by
     moveOrderWallet, not folded into the record UPDATE.

     Refused alongside a status change. The settle and unwind paths
     both read walletApplied off the up-front snapshot, so a draw and
     a completion/cancellation in one request would either settle
     membership credit against a stale figure or refund less than was
     taken. Two requests, both correct.
  ------------------------------------------------------- */

  let walletResult = null;

  if (body.walletDraw !== undefined || body.walletReturn !== undefined) {
    if (
      body.walletDraw !== undefined &&
      body.walletReturn !== undefined
    ) {
      return err("Take from wallet and return to wallet cannot be combined", 400);
    }

    const isReturn = body.walletReturn !== undefined;

    /*
     * The run's unspent credit, so a general-wallet draw leaves room for
     * the draw that happens at completion instead of competing with it.
     * Zero for a non-member, which makes the cap the plain outstanding
     * balance as before.
     */
    const membershipAllowance = beforeSnapshot.membershipId
      ? await getMembershipAllowance(beforeSnapshot.membershipId)
      : 0;

    if (
      body.status !== undefined &&
      String(body.status || "").trim().toLowerCase() !==
        String(beforeSnapshot.status || "").toLowerCase()
    ) {
      return err(
        "Change the status separately from taking wallet payment",
        400,
      );
    }

    if (String(beforeSnapshot.status || "").toLowerCase() === "cancelled") {
      return err("A cancelled record cannot take wallet payment", 400);
    }

    walletResult = await moveOrderWallet({
      db,
      orderId,
      tenantId: user.tenantId,
      customerId: beforeSnapshot.customerId,
      userId: user.userId,
      before: { ...beforeSnapshot, membershipAllowance },
      type: isReturn ? "credit" : "debit",
      amount: isReturn ? body.walletReturn : body.walletDraw,
    });

    if (!walletResult.ok) {
      return err(walletResult.error, walletResult.status || 400);
    }

    events.push({
      eventType: "payment_changed",
      summary: isReturn
        ? `Returned to wallet ₹${walletResult.moved.toLocaleString("en-IN")}`
        : `Paid from wallet ₹${walletResult.moved.toLocaleString("en-IN")}`,
      detail: {
        wallet: isReturn ? "returned" : "drawn",
        requested: Number(isReturn ? body.walletReturn : body.walletDraw),
        moved: walletResult.moved,
        clamped: walletResult.clamped,
        walletApplied: walletResult.walletApplied,
        balanceAfter: walletResult.balanceAfter,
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

  /*
   * A wallet-only request has already committed its transaction by the
   * time we get here, so it must not fall through to "Nothing to update"
   * — the money is gone and the order is updated, this is a success.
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

    const wasCompleted = String(prevStatus).toLowerCase() === "completed";

    const nowCompleted = normalizedNext === "completed";

    const nowCancelled = normalizedNext === "cancelled";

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
       * MEMBERSHIP — settle the member's credit on completion, not at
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
       * Best-effort — never blocks completion.
       *
       * Gated on paymentSource: a record set to "wallet" or "external"
       * must not have its allowance silently consumed, which is exactly
       * what happened before paymentSource existed — a member paying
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
       * INVENTORY — deduct stock for order items linked to an
       * inventory item (best-effort; never blocks completion).
       */
      try {
        await deductStockForOrder(user.tenantId, orderId, before.items);
      } catch (stockError) {
        console.error("Stock deduction failed:", stockError);
      }

      /*
       * REFERRAL REWARDS — when this completing order/booking is the
       * referred customer's first qualifying one, credit both sides of
       * the referral into their customer wallets.
       *
       * Best-effort like invoice and inventory: a wallet write must never
       * stop an order completing. The payout is idempotent and keyed off
       * the order row, so re-completing retries only what is still owed.
       *
       * Bookings are order rows with a booking mode, so this one hook
       * covers orders and bookings together.
       */
      try {
        await processReferralRewardForOrder(user.tenantId, orderId);
      } catch (referralError) {
        console.error("Referral reward failed:", referralError);
      }
    }

    if (nowCancelled) {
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
    }

    /*
     * REFUNDS / REVERSALS — return everything the order took.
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
     *   general wallet — debited at checkout. Refunded here as
     *     walletApplied − membershipWalletPaid.
     *   membership allowance — drawn at completion. reverseMembershipUsage
     *     returns it to the run and unwinds the run's counters;
     *     membershipWalletPaid is the amount it drew.
     *
     * Refunding the membership draw into the general wallet would hand
     * the customer spendable cash the membership never funded, so this
     * split is not cosmetic.
     *
     * Guarded by "refundProcessed" so toggling in and out of a state
     * never double-refunds. Best-effort — never blocks the status change.
     */
    if ((nowCancelled || wasCompleted) && !before.refundProcessed) {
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
            reason: "Refund — order cancelled",
            orderId,
            createdBy: user.userId || null,
          });
        }

        if (membershipRunId) {
          await reverseMembershipUsage(user.tenantId, orderId);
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
     * REFERRAL BONUS CLAWBACK
     *
     * The referred customer is credited their bonus the moment a code binds,
     * which is what lets them spend it on this very order. If the order is
     * cancelled that bonus has to go back, or every signup is worth a free
     * bonus to the tenant.
     *
     * Deliberately a separate block from the refund above, and NOT gated on
     * "refundProcessed". Two reasons:
     *
     *   - it has its own idempotency (`referredClawbackedAt`), so it must not
     *     inherit a flag that belongs to a different movement. An order that
     *     completed, refunded, was re-completed and then cancelled would skip
     *     the whole refund block, and the bonus would survive.
     *
     *   - the rules in evaluateClawback decide whether this cancellation
     *     actually matters. A referral that already qualified keeps its
     *     bonus even if an unrelated later order is cancelled.
     *
     * Best-effort, like every other effect here: a failed clawback is logged
     * and must not block the status change the tenant actually asked for.
     */
    if (nowCancelled || wasCompleted) {
      try {
        const clawbackCustomerId = before.customerId;

        if (clawbackCustomerId) {
          await clawbackReferredBonus({
            tenantId: user.tenantId,
            customerId: clawbackCustomerId,
            orderId,
          });
        }
      } catch (clawbackError) {
        console.error("Referral clawback failed:", clawbackError);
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