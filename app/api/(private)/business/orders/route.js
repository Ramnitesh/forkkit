import { v4 as uuid } from "uuid";

import { ensureSchema, getDb } from "@/lib/mongodb";

import { json, err, jsonValue } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { supportsDelivery } from "@/lib/business-capabilities";
import {
  getEffectiveTenantSubscription,
  tenantHasStorefrontPro,
} from "@/lib/subscription";
import { validateOutletForWrite } from "@/lib/outlets";
import { ensureCustomerRecord } from "@/lib/customers";
import { normalizePhone } from "@/lib/phone";
import { logOrderEvent } from "@/lib/order-events";
import {
  applyMembershipDiscount,
} from "@/lib/membership";
import { getTenantEnabledModules } from "@/lib/wallet";
import { moveOrderWallet } from "@/lib/order-wallet";
import { getMembershipAllowance } from "@/lib/membership";
import { getRecordAccess } from "@/lib/record-access";
import { PAYMENT_SOURCES, normalizePaymentSource } from "@/lib/payment-source";
import { bindFulfillmentInstant } from "@/lib/order-window";
import { computeOrderPricing } from "@/lib/order-pricing";
import {
  normalizeOrderPayments,
  paymentsTotal,
} from "@/lib/order-payments";
import { nextOrderToken } from "@/lib/order-token";

/*
 * An order gets exactly one invoice (unique index on invoices."orderId"),
 * created automatically when the order is completed. Joined in as a LATERAL
 * so the list can offer a direct link to it. The aliases deliberately avoid
 * colliding with the orders column names, which are selected unqualified.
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
    "paymentMethod",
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
    "walletApplied",
    "membershipWalletPaid",
    "paymentSource",
    "checkOut",
    nights,
    "createdAt"
  FROM orders
`;

import { ALLOWED_STATUSES, normalizeOrderStatus } from "@/lib/order-status";
import { normalizeOrderItems } from "@/lib/order-items";
import { resolveAssignedStaffId } from "@/lib/assign-staff";

/** GET /api/business/orders - tenant's orders & bookings. */
export async function GET(request) {
  const { user, error } = await requirePermission(request, "orders", "read");

  if (error) return error;

  try {
    await ensureSchema();
    const db = getDb();

    const { searchParams } = new URL(request.url);

    const outletFilter = searchParams.get("outletId") || null;

    /* --- Filters ---------------------------------------------------
       Every filter value from the query string is bound as a parameter;
       none of it is concatenated into the SQL text. Mirrors the pattern
       in app/api/(private)/business/invoices/route.js.
    --------------------------------------------------------------- */

    const params = [user.tenantId, outletFilter];

    let baseWhere = `"tenantId" = $1 AND ($2::text IS NULL OR "outletId" = $2::text)`;

    const statusParam = searchParams.get("status");
    let isAttentionMode = false;
    let statusClause = '';
    if (statusParam) {
      const statuses = String(statusParam).split(',').map(st => normalizeOrderStatus(st)).filter(Boolean);
      isAttentionMode = statuses.length > 1;
      if (statuses.length > 1) {
        const placeholders = statuses.map((_, i) => `$${params.length + i + 1}`).join(', ');
        params.push(...statuses);
        statusClause = ` AND status IN (${placeholders})`;
      } else if (statuses.length === 1) {
        params.push(statuses[0]);
        statusClause = ` AND status = $${params.length}`;
      }
    }

    let where = baseWhere + statusClause;

    // Prioritize future appointments/bookings that need attention (regardless of date filter)
    if (isAttentionMode) {
      where = `(${where} OR (
        "tenantId" = $1 AND ($2::text IS NULL OR "outletId" = $2::text)
        AND (LOWER(COALESCE(mode,'')) IN ('booking','appointment','reservation') OR "scheduledAt" IS NOT NULL)
        AND LOWER(COALESCE(status,'')) NOT IN ('completed','cancelled')
        AND "scheduledAt" IS NOT NULL
        AND "scheduledAt"::timestamptz >= (NOW() - interval '2 hours')
        AND LOWER(COALESCE(status,'')) IN ('pending','confirmed','preparing','ready','in_transit','delivered')
      ))`;
    }

    /*
     * Fulfillment date, falling back to when the order was placed.
     *
     * Compared as parsed instants, NOT as text. `scheduledAt` is a `text`
     * column holding several different shapes - naive `2026-10-04T20:00`,
     * `2026-10-04T17:30:00`, `...+05:30`, `...000Z` - and a string comparison
     * against a UTC boundary reads the naive ones as UTC. An 8pm booking then
     * sorts past the end of its own IST day, which is `18:30Z`, and "Today"
     * drops it. See lib/order-window.js for the full account.
     *
     * The zone for offset-less values comes from the caller, because the naive
     * strings were typed on the clock of whoever entered them and read back on
     * the same clock. It falls back to the database session zone.
     */
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    if (from || to) {
      const { expression } = bindFulfillmentInstant(
        params,
        searchParams.get("tz"),
      );

      // `::timestamptz` on the bound value is not optional. Every value in
      // `params` arrives as text, and Postgres will not compare a `timestamp`
      // against a `text` - it only ever worked here because both sides used to
      // be text. Without the cast this throws "operator does not exist" on the
      // first filtered request rather than returning wrong rows, which at least
      // fails loudly.
      if (from) {
        params.push(from);
        where += ` AND ${expression} >= $${params.length}::timestamptz`;
      }

      if (to) {
        params.push(to);
        where += ` AND ${expression} < $${params.length}::timestamptz`;
      }
    }

    // Deep-link support: /business/orders?search= matches the order
    // reference, customer name, or customer phone.
    const search = String(searchParams.get("search") || "")
      .trim()
      .slice(0, 120);

    if (search) {
      params.push(`%${search}%`);
      where += ` AND (id ILIKE $${params.length} OR customer->>'name' ILIKE $${params.length} OR customer->>'phone' ILIKE $${params.length})`;
    }

    // Clamped to a numeric range here, so interpolating the resulting
    // limit/offset as literals is safe. Postgres cannot infer the type of a
    // bare `LIMIT $n`; bound params fail with "could not determine data
    // type of parameter".
    const limit = Math.min(
      Math.max(Number(searchParams.get("limit")) || 25, 1),
      100,
    );

    const page = Math.max(Number(searchParams.get("page")) || 1, 1);

    const offset = (page - 1) * limit;

    const { rows: orders } = await db.query(
      `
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
          "paymentMethod",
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
          "walletApplied",
          "membershipWalletPaid",
          "pointsRedeemed",
          "discount",
          "checkOut",
          nights,
          "createdAt",
          "paymentSource",
          inv."invoiceId",
          inv."invoiceNumber",
          inv."invoiceStatus"
        FROM orders
        ${INVOICE_JOIN}
        WHERE ${where}
        ORDER BY "createdAt" DESC
        LIMIT ${limit} OFFSET ${offset}
      `,
      params,
    );

    // Shares the same WHERE, so the count can never disagree with the rows.
    const { rows: countRows } = await db.query(
      `
        SELECT COUNT(*)::int AS count
        FROM orders
        WHERE ${where}
      `,
      params,
    );

    const total = Number(countRows[0]?.count || 0);

    const { rows: tenant } = await db.query(
      `
        SELECT id, slug, name, template, "orderStatusSettings"
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
      [user.tenantId],
    );

    const effectiveSubscription = await getEffectiveTenantSubscription(
      user.tenantId,
    );

    const planSlug = String(
      effectiveSubscription?.planSlug || "free",
    ).toLowerCase();

    /*
     * "Free" means "not Storefront Pro" - the same single predicate
     * every paid-vs-free gate uses. Informational only on this page;
     * the booking entitlement comes from getRecordAccess below.
     */
    const isFreePlan = !(await tenantHasStorefrontPro(user.tenantId));

    /*
     * Booking entitlement for the Orders & Appointments page.
     *
     * Counts the tenant's booking records across ALL time and outside the
     * active filter on purpose: this is a grandfather check, not a list
     * count. A tenant who took a booking last year must keep seeing it
     * even while their view is narrowed to today, otherwise the page
     * would lock them out of their own history.
     *
     * The predicate mirrors getRecordKind() in lib/record-access.js:
     * mode decides, and a scheduledAt fallback only applies to records
     * whose mode is not a recognised order mode.
     */
    const { rows: bookingCountRows } = await db.query(
      `
        SELECT COUNT(*)::int AS count
        FROM orders
        WHERE "tenantId" = $1
          AND (
            LOWER(COALESCE(mode, '')) IN ('booking', 'appointment', 'reservation')
            OR (
              LOWER(COALESCE(mode, '')) NOT IN ('pickup', 'delivery', 'dine-in')
              AND "scheduledAt" IS NOT NULL
            )
          )
      `,
      [user.tenantId],
    );

    const access = getRecordAccess({
      template: tenant[0]?.template,
      planSlug,
      bookingCount: Number(bookingCountRows[0]?.count || 0),
    });

    /*
     * isFreePlan is now only informational. Whether bookings are visible
     * is decided by access.bookingLocked, which also grandfather-credits
     * a tenant that already holds booking records.
     */

    const statusFilterOut = statusParam || null;

    return json({
      /*
       * Items are normalized on the way out, not at the write alone.
       * Rows written by older builds - bookings, chiefly - carry
       * `{ name, price }` with no `qty`/`unitPrice`, and this list is
       * what the order drawer seeds its bill from: read raw, one of
       * those rows prices at ₹0, reads as settled and completes itself
       * the moment it is opened. Normalizing here also means an edit
       * saves a canonical line back, so the row heals as it is used.
       */
      orders: orders.map((order) => ({
        ...order,
        items: normalizeOrderItems(order.items),
      })),
      // Lets the client show an accurate result count and pager. Without it
      // the UI cannot tell "3 results" from "3 of thousands".
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
      // Echoed back so the client can render the active filter chips
      // without re-deriving the server's normalization.
      filters: {
        status: statusFilterOut,
        from: from || null,
        to: to || null,
        search: search || null,
      },
      tenant: tenant[0] || null,
      // Server-resolved so the page renders the same view the API decided
      // on. Orders are always visible; bookings are gated on the
      // `bookings` feature, grandfathered by the count above.
      access,
      bookingCount: Number(bookingCountRows[0]?.count || 0),
      subscription: {
        planName: effectiveSubscription?.planName || "Free",
        planSlug,
        isFreePlan,
      },
    });
  } catch (error) {
    console.error("Business orders error:", error);
    return json({ error: "Failed to load orders" }, 500);
  }
}

/**
 * POST /api/business/orders - tenant records an offline order / appointment.
 */
export async function POST(request) {
  const { user, error } = await requirePermission(request, "orders", "create");

  if (error) return error;

  try {
    await ensureSchema();
    const db = getDb();
    const body = await request.json();

    /* -------------------------------------------------------
       CUSTOMER
    ------------------------------------------------------- */

    const customerName = String(body.customer?.name || "").trim();

    if (!customerName) {
      return err("Customer name is required", 400);
    }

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
        return err("Customer not found", 400);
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
     * lib/assign-staff.js): the person asked for while they are still an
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
     */
    const requestedStaffId = String(body.assignedStaffId || "").trim();

    if (requestedStaffId) {
      if (!["owner", "manager", "super_admin"].includes(user.role)) {
        return err("Only the owner or a manager can assign staff", 403);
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
     * The shared normalizer (lib/order-items.js) is used rather than a
     * third local copy: same trimmed name, whole qty >= 1, non-negative
     * unit price - plus the `price` fallback, so an order line submitted
     * in the shape the booking route used to store cannot be written
     * back at ₹0.
     */
    const items = normalizeOrderItems(body.items).filter(
      (item) => item.name,
    );

    const subtotal = items.reduce(
      (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 1),
      0,
    );

    const mode = String(body.mode || "pickup").trim();

    const { rows: tenantRows } = await db.query(
      `
        SELECT id, slug, template, "deliveryFee"
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
      [user.tenantId],
    );

    const tenant = tenantRows[0];

    if (!tenant) {
      return err("Business not found", 404);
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
        });

        membershipApplied = result.membershipApplied;

        membershipDiscount = result.membershipDiscount;

        membershipPlanId = result.membershipPlanId;

        membershipRunId = result.membershipId;

        membershipItems = result.membershipItems;

        membershipEligibleAmount = result.membershipEligibleAmount;

        total = Math.max(0, total - membershipDiscount);
      }
    }

    const pricing = computeOrderPricing({
      subtotal,
      deliveryFee,
      membershipDiscount,
      manualDiscount: body.manualDiscount,
      taxRate: body.taxRate,
    });

    total = pricing.total;

    const parsedPayments = normalizeOrderPayments(body.payments);

    if (!parsedPayments.ok) {
      return err(parsedPayments.error, 400);
    }

    const payments = parsedPayments.payments;

    if (payments.length) {
      const allocated = paymentsTotal(payments);

      if (Math.abs(allocated - total) > 0.01) {
        return err("Payment rows must add up to the order total", 400);
      }

      if (
        payments.some((payment) => payment.method === "membership") &&
        !membershipRunId
      ) {
        return err("This customer has no membership to charge", 400);
      }
    }

    const scheduledAt =
      body.scheduledAt === null || String(body.scheduledAt || "").trim() === ""
        ? null
        : String(body.scheduledAt).trim();

    if (scheduledAt && Number.isNaN(new Date(scheduledAt).getTime())) {
      return err("Invalid scheduled time", 400);
    }

    const status = String(body.status || "pending").trim().toLowerCase();

    if (!ALLOWED_STATUSES.includes(status)) {
      return err("Invalid status", 400);
    }

    if (body.paymentSource !== undefined) {
      const source = String(body.paymentSource || "").trim().toLowerCase();

      if (!PAYMENT_SOURCES.includes(source)) {
        return err("Invalid payment source", 400);
      }
    }

    /* -------------------------------------------------------
       OUTLET (optional)
    ------------------------------------------------------- */

    const outletCheck = await validateOutletForWrite(user.tenantId, body.outletId);

    if (!outletCheck.ok) {
      return err(outletCheck.error, 400);
    }

    const outletId = outletCheck.outlet ? outletCheck.outlet.id : null;

    /* -------------------------------------------------------
       RESOURCE (optional, bookings only)
    ------------------------------------------------------- */

    /*
     * The chosen table/room/bed/seat, validated to belong to this tenant
     * and still active - the same rules the storefront booking route uses,
     * so a walk-in booking and a guest booking cannot disagree about what
     * is bookable.
     */
    let resourceId = null;

    if (String(body.resourceId || "").trim()) {
      const { rows: resourceRows } = await db.query(
        `
          SELECT id FROM resources
          WHERE id = $1 AND "tenantId" = $2 AND "isActive" = true
          LIMIT 1
        `,
        [String(body.resourceId).trim(), user.tenantId],
      );

      if (!resourceRows.length) {
        return err("Selected resource is not available", 400);
      }

      resourceId = resourceRows[0].id;
    }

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

    await db.query(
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
          "createdAt"
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33)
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
        new Date().toISOString(),
      ],
    );

    const { rows: orderRows } = await db.query(
      `
        ${ORDER_PROJECTION}
        WHERE id=$1 AND "tenantId"=$2
      `,
      [orderId, user.tenantId],
    );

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
      summary: `Record created (${mode})${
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

    return json(
      {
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
      201,
    );
  } catch (error) {
    console.error("Business order creation error:", error);
    return json({ error: "Failed to create record" }, 500);
  }
}
