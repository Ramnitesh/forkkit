/*
 * Creating an order from the counter: customer, staff, items and totals,
 * membership, payments, booking, the insert and an optional wallet draw.
 */
import { v4 as uuid } from "uuid";
import { jsonValue } from "@/api/_lib/helpers";
import { recordCreatedLabel } from "@/lib/orders/record-labels";
import { supportsDelivery } from "@/lib/business/business-capabilities";
import { validateOutletForWrite } from "@/lib/business/outlets";
import { ensureCustomerRecord } from "@/lib/business/customers";
import { normalizePhone } from "@/lib/core/phone";
import { logOrderEvent } from "@/lib/orders/order-events";
import { applyMembershipDiscount, getMembershipAllowance } from "@/lib/growth/membership";
import { getTenantEnabledModules } from "@/lib/growth/wallet";
import { moveOrderWallet } from "@/lib/orders/order-wallet";
import { BOOKING_MODES } from "@/lib/auth/record-access";
import { applyResourcePricing, createBooking, normalizeBookingType } from "@/lib/bookings/bookings";
import { PAYMENT_SOURCES, normalizePaymentSource } from "@/lib/payments/payment-source";
import { computeOrderPricing } from "@/lib/orders/order-pricing";
import { loadGstContext } from "@/lib/orders/gst/order-gst";
import { readBillAs } from "@/lib/orders/gst/bill-as";
import { normalizeOrderPayments, paymentsTotal } from "@/lib/payments/order-payments";
import { stampPayments } from "@/lib/payments/payment-stamps";
import { nextOrderToken } from "@/lib/orders/order-token";
import { deductProductStockForOrder } from "@/lib/orders/inventory";
import { kindForMode, resolveOrderStatusSettings, resolveTenantStatus } from "@/lib/orders/order-status-config";
import { normalizeOrderItems } from "@/lib/orders/order-items";
import { syncOrderCommissionSafe } from "@/lib/business/staff-commission";
import { syncManagerCommissionSafe } from "@/lib/business/manager-commission";
import { syncOrderIncentives } from "@/lib/business/staff-incentive";
import { applyVariantCombinationPricing } from "@/lib/orders/order-product-pricing";
import { resolveAssignedStaffId } from "@/lib/bookings/assign-staff";
import { getStaffRecordScope } from "@/lib/auth/staff-access";
import { withTransaction } from "@/lib/core/transaction.mjs";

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
    "paymentScreenshot",
    "paymentMethod",
    "assignedStaffId",
    "resourceId",
    "bookingId",
    "membershipDiscount",
    "membershipPlanId",
    "membershipId",
    "membershipApplied",
    "membershipItems",
    "membershipEligibleAmount",
    "manualDiscount",
    "taxRate",
    "taxAmount",
    "docTypeOverride",
    "buyerGstin",
    "payments",
    "token",
    "tokenDate",
    "tokenNumber",
    "walletApplied",
    "membershipWalletPaid",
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
    ) AS "resourceIds"
  FROM orders
`;

/*
 * Records an order or appointment taken by the business. Answers { body, status }
 * or, when the request is refused, { error, status }.
 */
export async function createOrder({ db, user, body }) {
  /* -------------------------------------------------------
     CUSTOMER
  ------------------------------------------------------- */

  /* The customer is optional: with no name the record is kept as a walk-in. */
  const customerName = String(body.customer?.name || "").trim() || "Walk-in";

  /*
   * Canonical phone, same as the storefront. This used to be a plain
   * `.trim()`, so anything an operator pasted with a country code or
   * spacing went into `orders.customer->>'phone'` verbatim while
   * `ensureCustomerRecord` below resolved the account from the
   * digits-only form. The order's own snapshot and the account it was
   * linked to could then describe two different people, and the customer
   * could never load that order from their own history.
   */
  const customer = {
    name: customerName,
    phone: normalizePhone(body.customer?.phone),
    address: String(body.customer?.address || "").trim(),
    tableNumber: String(body.customer?.tableNumber || "").trim(),
    googleMapsUrl: String(body.customer?.googleMapsUrl || "").trim(),
  };

  /*
   * Link the record to a customer account:
   *  - explicit customerId must belong to this tenant, or
   *  - a phone number auto-links to the existing directory customer
   *    (or creates one so the customer shows up in the directory).
   */
  let customerId = null;

  if (String(body.customerId || "").trim()) {
    const { rows: customerRows } = await db.query(
      `
          SELECT id FROM customers
          WHERE id = $1 AND "tenantId" = $2
          LIMIT 1
        `,
      [String(body.customerId).trim(), user.tenantId],
    );

    if (!customerRows.length) {
      return { error: "Customer not found", status: 400 };
    }

    customerId = customerRows[0].id;
  } else if (customer.phone) {
    customerId = await ensureCustomerRecord({
      tenantId: user.tenantId,
      phone: customer.phone,
      name: customerName,
      source: "walkin",
    });
  }

  /* -------------------------------------------------------
     ASSIGNED STAFF (owner / manager only)
  ------------------------------------------------------- */

  /*
   * Who served the customer, resolved by the shared helper (see
   * lib/bookings/assign-staff.js): the person asked for while they are still an
   * active user of this tenant (the owner counts - the public booking
   * route has always accepted them), the OWNER when that id no longer
   * resolves, and the OWNER by default while the tenant has no active
   * staff yet - the first record a new business creates should belong
   * to the person actually doing the work, not to nobody.
   *
   * This used to 400 with "Staff member not found" whenever the id was
   * not an active staff/manager, which is exactly what a business with
   * no staff hit: it had nobody to pick from the dropdown and nobody
   * to correct the record with.
   *
   * Only an EXPLICIT assignment is permission-gated, as before. The
   * fallbacks are not a staff choice - they are the record defaulting
   * to the owner - and a staff-role user's own record must not 403 on
   * its way in.
   *
   * When staff record scoping is active (teams feature + staff role), a
   * new record is assigned to its creator. Otherwise a staff-created
   * record would default to unassigned, immediately disappear from their
   * own list, and look like the save failed.
   */
  const staffScopeId = await getStaffRecordScope(user);

  let requestedStaffId = String(body.assignedStaffId || "").trim();

  if (staffScopeId) {
    /* A staff member's own bill starts with them, and may be handed to anyone. */
    requestedStaffId = requestedStaffId || staffScopeId;
  } else if (requestedStaffId) {
    if (!["owner", "manager", "super_admin"].includes(user.role)) {
      return { error: "Only the owner or a manager can assign staff", status: 403 };
    }
  }

  const assignedStaffId = await resolveAssignedStaffId({
    tenantId: user.tenantId,
    requestedId: requestedStaffId,
  });

  /* -------------------------------------------------------
     ITEMS + TOTALS
  ------------------------------------------------------- */

  /*
   * The shared normalizer (lib/orders/order-items.js) is used rather than a
   * third local copy: same trimmed name, whole qty >= 1, non-negative
   * unit price - plus the `price` fallback, so an order line submitted
   * in the shape the booking route used to store cannot be written
   * back at ₹0.
   */
  let items = normalizeOrderItems(body.items).filter(
    (item) => item.name,
  );

  /*
   * A POS resource line is billable, but its cart price and quantity are
   * display values: re-derive both from the tenant's resource row so a
   * stale cart cannot under-charge or claim more units than `stockQty`.
   */
  const resourcePricing = await applyResourcePricing(db, {
    tenantId: user.tenantId,
    items,
    resourceQuantities: body.resourceQuantities,
    resourceIds: [
      body.resourceId,
      ...(Array.isArray(body.resourceIds) ? body.resourceIds : []),
    ],
    scheduledAt: body.scheduledAt,
    checkOut: body.checkOut,
    nights: body.nights,
    outletId: body.outletId,
  });

  if (!resourcePricing.ok) {
    return { error: resourcePricing.error, status: 400 };
  }

  items = resourcePricing.items;

  const combinationPricing = await applyVariantCombinationPricing(
    db,
    user.tenantId,
    items,
  );

  if (!combinationPricing.ok) {
    return { error: combinationPricing.error, status: 400 };
  }

  items = combinationPricing.items;

  const resourceIds = resourcePricing.resourceIds;
  const resourceId = resourcePricing.resourceId;
  const validatedResourceQuantities = resourcePricing.resourceQuantities;

  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 1),
    0,
  );

  const mode = String(body.mode || "pickup").trim();

  const { rows: tenantRows } = await db.query(
    `
        SELECT id, slug, template, "deliveryFee", "orderStatusSettings"
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
    [user.tenantId],
  );

  const tenant = tenantRows[0];

  if (!tenant) {
    return { error: "Business not found", status: 404 };
  }

  const deliveryFee =
    mode === "delivery" && supportsDelivery(tenant.template)
      ? Number(tenant.deliveryFee || 0)
      : 0;

  let total = subtotal + deliveryFee;

  /* -------------------------------------------------------
     MEMBERSHIP DISCOUNT
     A directory customer with an active membership gets their
     plan discount applied to eligible items (scope + remaining
     share balance respected for shared runs). The usage is
     recorded against their membership run below.
  ------------------------------------------------------- */

  let membershipApplied = null;

  let membershipDiscount = 0;

  let membershipPlanId = null;

  let membershipRunId = null;

  let membershipItems = [];

  let membershipEligibleAmount = 0;

  if (customerId && total > 0) {
    const modules = await getTenantEnabledModules(user.tenantId);

    if (modules.includes("membership")) {
      /*
       * The counter toggle decides whether to deduct from the
       * member's balance (applyMembership). Scope + shared-run
       * cap respected; declined memberships are still tagged so
       * the payment details can show "Membership not applied".
       */
      const result = await applyMembershipDiscount({
        tenantId: user.tenantId,
        customerId,
        items: items.map((item) => ({
          productId: String(item.productId || ""),
          name: item.name,
          qty: item.qty,
          unitPrice: Number(item.unitPrice || 0),
        })),
        applyMembership: body.applyMembership === true,
        membershipId: body.membershipId || null,
      });

      if (body.applyMembership === true && body.membershipId && !result.membershipId) {
        return { error: "That membership can't be used any more. Choose another.", status: 400 };
      }

      membershipApplied = result.membershipApplied;

      membershipDiscount = result.membershipDiscount;

      membershipPlanId = result.membershipPlanId;

      membershipRunId = result.membershipId;

      membershipItems = result.membershipItems;

      membershipEligibleAmount = result.membershipEligibleAmount;

      total = Math.max(0, total - membershipDiscount);
    }
  }

  const billAs = readBillAs(body);

  if (billAs.error) return { error: billAs.error, status: 400 };

  const pricing = computeOrderPricing({
    subtotal,
    deliveryFee,
    membershipDiscount,
    manualDiscount: body.manualDiscount,
    taxRate: body.taxRate,
    gst: await loadGstContext({ db, tenantId: user.tenantId, items, customerId }),
  });

  total = pricing.total;

  const parsedPayments = normalizeOrderPayments(body.payments);

  if (!parsedPayments.ok) {
    return { error: parsedPayments.error, status: 400 };
  }

  const payments = stampPayments(parsedPayments.payments);

  if (payments.some((payment) => payment.method === "outstanding")) {
    return {
      error: "Save the order first, then put it on outstanding when collecting payment",
      status: 400,
    };
  }

  if (payments.length) {
    const allocated = paymentsTotal(payments);

    if (Math.abs(allocated - total) > 0.01) {
      return { error: "Payment rows must add up to the order total", status: 400 };
    }

    if (
      payments.some((payment) => payment.method === "membership") &&
      !membershipRunId
    ) {
      return { error: "This customer has no membership to charge", status: 400 };
    }
  }

  const scheduledAt =
    body.scheduledAt === null || String(body.scheduledAt || "").trim() === ""
      ? null
      : String(body.scheduledAt).trim();

  if (scheduledAt && Number.isNaN(new Date(scheduledAt).getTime())) {
    return { error: "Invalid scheduled time", status: 400 };
  }

  const statusConfig = resolveOrderStatusSettings(tenant);
  const statusKind = kindForMode(mode);
  const requestedStatus = String(body.status || "pending")
    .trim()
    .toLowerCase();
  const status =
    resolveTenantStatus(statusConfig, statusKind, requestedStatus) ||
    (requestedStatus === "pending" ? "pending" : null);

  if (!status) {
    return { error: "Invalid status", status: 400 };
  }

  if (body.paymentSource !== undefined) {
    const source = String(body.paymentSource || "").trim().toLowerCase();

    if (!PAYMENT_SOURCES.includes(source)) {
      return { error: "Invalid payment source", status: 400 };
    }
  }

  /* -------------------------------------------------------
     OUTLET (optional)
  ------------------------------------------------------- */

  const outletCheck = await validateOutletForWrite(user.tenantId, body.outletId);

  if (!outletCheck.ok) {
    return { error: outletCheck.error, status: 400 };
  }

  const outletId = outletCheck.outlet ? outletCheck.outlet.id : null;

  /* -------------------------------------------------------
     RESOURCE (optional, bookings only)
  ------------------------------------------------------- */

  /*
   * `applyResourcePricing` above already validated every id, active flag,
   * quantity and price. The first selection remains the legacy
   * `orders.resourceId` / `bookings.resourceId`; the complete list and
   * per-unit counts are written below.
   */

  /* -------------------------------------------------------
     POS TOKEN
  ------------------------------------------------------- */

  let tokenInfo = {
    token: null,
    tokenDate: null,
    tokenNumber: null,
  };

  if (body.tokenize === true) {
    tokenInfo = await nextOrderToken(
      db,
      user.tenantId,
      body.businessDate,
    );
  }

  /* -------------------------------------------------------
     INSERT
  ------------------------------------------------------- */

  const orderId = uuid();
  const createdAt = new Date().toISOString();
  const normalizedMode = String(mode || "").trim().toLowerCase();
  const bookingMode = BOOKING_MODES.includes(normalizedMode);

  /*
   * The customer snapshot is what account, business and POS surfaces read
   * for stay/resource details, so carry the same per-resource counts the
   * booking layer receives.
   */
  if (Object.keys(validatedResourceQuantities).length) {
    customer.resourceQuantities = validatedResourceQuantities;
  }

  /*
   * Keep the reservation layer in step with the order. A booking-like
   * record gets a `bookings` row before the order is written, so the
   * complete resource list is persisted even if a later read happens
   * before the startup backfill. The deterministic id keeps retries
   * safe and mirrors the legacy backfill convention.
   */
  let bookingId = null;

  /* One transaction: a booking must not hold a table for an order that failed. */
  await withTransaction(db, async (client) => {
    if (bookingMode) {
      bookingId = `booking_${orderId}`;

      await createBooking(client, {
        id: bookingId,
        tenantId: tenant.id,
        tenantSlug: tenant.slug,
        outletId,
        customerId,
        customer,
        resourceId,
        resourceIds,
        resourceQuantities: validatedResourceQuantities,
        assignedStaffId,
        scheduledAt,
        checkOut: String(body.checkOut || "").trim() || null,
        nights: body.nights,
        guests: body.guests,
        status,
        source: "manual",
        bookingType:
          normalizeBookingType(body.bookingType) ||
          (normalizedMode === "appointment"
            ? "appointment"
            : normalizedMode === "reservation"
              ? "reservation"
              : "booking"),
        notes: body.notes,
        occasion: body.occasion,
        createdBy: user.userId,
        createdAt,
      });
    }

    await client.query(
      `
          INSERT INTO orders (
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
            "assignedStaffId",
            "resourceId",
            "membershipDiscount",
            "membershipPlanId",
            "membershipId",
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
            "paymentSource",
            "createdAt",
            "bookingId",
            "docTypeOverride",
            "buyerGstin"
          )
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36)
        `,
      [
        orderId,
        tenant.id,
        tenant.slug,
        outletId,
        customerId,
        jsonValue(customer),
        mode,
        scheduledAt,
        String(body.occasion || "").trim() || null,
        String(body.cakeMessage || "").trim() || null,
        String(body.notes || "").trim() || null,
        jsonValue(items),
        subtotal,
        deliveryFee,
        total,
        status,
        assignedStaffId,
        resourceId,
        membershipDiscount,
        membershipPlanId,
        membershipRunId,
        membershipApplied,
        jsonValue(membershipItems),
        membershipEligibleAmount,
        pricing.manualDiscount,
        pricing.taxRate,
        pricing.taxAmount,
        jsonValue(payments),
        tokenInfo.token,
        tokenInfo.tokenDate,
        tokenInfo.tokenNumber,
        normalizePaymentSource(body.paymentSource),
        createdAt,
        bookingId,
        billAs.values.docTypeOverride ?? null,
        billAs.values.buyerGstin ?? null,
      ],
    );
  });

  const { rows: orderRows } = await db.query(
    `
        ${ORDER_PROJECTION}
        WHERE id=$1 AND "tenantId"=$2
      `,
    [orderId, user.tenantId],
  );

  if (String(status).toLowerCase() === "completed") {
    try {
      await deductProductStockForOrder(user.tenantId, orderId);
    } catch (stockError) {
      console.error("Product stock deduction failed:", stockError);
    }
  }

  /*
   * Membership usage is NOT recorded here - the discounted amount is
   * consumed from the member's balance only when the order is marked
   * completed (see business/orders/[id] PATCH).
   */

  /* -------------------------------------------------------
     WALLET PAYMENT (optional, staff-initiated)

     Settles part or all of a walk-in bill from the customer's
     stored balance at the counter. Runs after the row exists so
     the movement is recorded against a real order id.

     The order is kept even if the draw fails: it is a legitimate
     sale, the money simply did not move. Reporting the failure
     alongside the created order lets the UI say so plainly
     instead of pretending the whole thing rolled back.
   ------------------------------------------------------- */

  let walletResult = null;
  let walletError = null;

  if (body.walletDraw !== undefined) {
    /*
     * A fresh record has drawn from neither pot. The membership
     * allowance is reserved so an upfront wallet draw cannot consume
     * the credit that is still going to be drawn at completion.
     */
    const fresh = {
      total,
      walletApplied: 0,
      membershipWalletPaid: 0,
      paymentSource: normalizePaymentSource(body.paymentSource),
      subtotal,
      membershipId: membershipRunId,
      membershipDiscount,
      membershipEligibleAmount,
      membershipAllowance: membershipRunId
        ? await getMembershipAllowance(membershipRunId)
        : 0,
    };

    walletResult = await moveOrderWallet({
      db,
      orderId,
      tenantId: user.tenantId,
      customerId,
      userId: user.userId,
      before: fresh,
      type: "debit",
      amount: body.walletDraw,
    });

    if (!walletResult.ok) {
      walletError = walletResult.error;
      walletResult = null;
    }
  }

  // Record the create event (best-effort, never blocks the response).
  await logOrderEvent({
    tenantId: user.tenantId,
    orderId,
    eventType: "created",
    summary: `${recordCreatedLabel(tenant.template, mode)}${
        assignedStaffId
          ? assignedStaffId === requestedStaffId
            ? " - staff assigned"
            : requestedStaffId
              ? " - owner assigned (requested staff not found)"
              : " - owner assigned (no staff yet)"
          : ""
      }${membershipDiscount > 0 ? ` - membership discount ₹${membershipDiscount}` : ""}`,
    detail: {
      mode,
      items: items.length,
      total,
      scheduledAt: scheduledAt || null,
      customerId: customerId || null,
      assignedStaffId: assignedStaffId || null,
      membershipDiscount: membershipDiscount || null,
      membershipApplied: membershipApplied ?? null,
      membershipPlanId: membershipPlanId || null,
    },
    user,
  });

  /*
   * Re-read after a draw: orderRows was fetched before the money
   * moved, so its walletApplied is stale and would render a bill
   * that does not match the ledger.
   */
  let createdOrder = orderRows[0] || null;

  if (walletResult) {
    const { rows: freshRows } = await db.query(
      `
          ${ORDER_PROJECTION}
          WHERE id=$1 AND "tenantId"=$2
        `,
      [orderId, user.tenantId],
    );

    createdOrder = freshRows[0] || createdOrder;
  }

  if (assignedStaffId || items.some((item) => item?.staffId)) {
    await syncOrderCommissionSafe(db, {
      tenantId: user.tenantId,
      orderId,
      userId: user.userId,
    });
  }

  await syncManagerCommissionSafe(db, { tenantId: user.tenantId, orderId, userId: user.userId });
  await syncOrderIncentives(db, { tenantId: user.tenantId, orderId, userId: user.userId });

  return {
    status: 201,
    body: {
      success: true,
      order: createdOrder,
      wallet: walletResult
        ? {
            type: walletResult.type,
            moved: walletResult.moved,
            clamped: walletResult.clamped,
            balanceAfter: walletResult.balanceAfter,
            walletApplied: walletResult.walletApplied,
          }
        : null,
      // The order was still created; only the payment failed.
      walletError: walletError || null,
    },
  };
}
