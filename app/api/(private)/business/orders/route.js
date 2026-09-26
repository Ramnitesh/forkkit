import { v4 as uuid } from "uuid";

import { ensureSchema, getDb } from "@/lib/mongodb";

import { json, err, jsonValue } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { supportsDelivery } from "@/lib/business-capabilities";
import { getEffectiveTenantSubscription } from "@/lib/subscription";
import { validateOutletForWrite } from "@/lib/outlets";
import { ensureCustomerRecord } from "@/lib/customers";
import { logOrderEvent } from "@/lib/order-events";
import {
  applyMembershipDiscount,
} from "@/lib/membership";
import { getTenantEnabledModules } from "@/lib/wallet";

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
    "assignedStaffId",
    "resourceId",
    "membershipDiscount",
    "membershipPlanId",
    "membershipId",
    "membershipApplied",
    "membershipItems",
    "membershipEligibleAmount",
    "createdAt"
  FROM orders
`;

const ALLOWED_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "ready",
  "completed",
  "cancelled",
];

/** GET /api/business/orders — tenant's orders & bookings. */
export async function GET(request) {
  const { user, error } = await requirePermission(request, "orders", "read");

  if (error) return error;

  try {
    await ensureSchema();
    const db = getDb();

    const { searchParams } = new URL(request.url);

    const outletFilter = searchParams.get("outletId") || null;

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
          notes,
          items,
          subtotal,
          "deliveryFee",
          total,
          status,
          "paymentType",
          "paymentAmount",
          "paymentStatus",
          "assignedStaffId",
          "resourceId",
          "membershipDiscount",
          "membershipPlanId",
          "membershipId",
          "membershipApplied",
          "membershipItems",
          "membershipEligibleAmount",
          "walletApplied",
          "membershipWalletPaid",
          "pointsRedeemed",
          "discount",
          "createdAt"
        FROM orders
        WHERE "tenantId" = $1
          AND ($2::text IS NULL OR "outletId" = $2::text)
        ORDER BY "createdAt" DESC
        LIMIT 100
      `,
      [user.tenantId, outletFilter],
    );
    const { rows: tenant } = await db.query(
      `
        SELECT id, slug, name, template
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

    const isFreePlan = Boolean(
      effectiveSubscription?.isFree ||
        planSlug === "free" ||
        Number(effectiveSubscription?.planPrice || 0) <= 0,
    );

    return json({
      orders,
      tenant: tenant[0] || null,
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
 * POST /api/business/orders — tenant records an offline order / appointment.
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

    const customer = {
      name: customerName,
      phone: String(body.customer?.phone || "").trim(),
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

    let assignedStaffId = null;

    if (String(body.assignedStaffId || "").trim()) {
      if (!["owner", "manager", "super_admin"].includes(user.role)) {
        return err("Only the owner or a manager can assign staff", 403);
      }

      const { rows: staffRows } = await db.query(
        `
          SELECT id FROM users
          WHERE id = $1
            AND "tenantId" = $2
            AND role IN ('staff', 'manager')
            AND "isActive" = true
          LIMIT 1
        `,
        [String(body.assignedStaffId).trim(), user.tenantId],
      );

      if (!staffRows.length) {
        return err("Staff member not found", 400);
      }

      assignedStaffId = staffRows[0].id;
    }

    /* -------------------------------------------------------
       ITEMS + TOTALS
    ------------------------------------------------------- */

    const items = Array.isArray(body.items)
      ? body.items
          .map((item) => ({
            ...item,
            name: String(item.name || "").trim(),
            qty: Math.max(1, Math.floor(Number(item.qty || 1))),
            unitPrice: Math.max(0, Number(item.unitPrice || 0)),
          }))
          .filter((item) => item.name)
      : [];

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

    /* -------------------------------------------------------
       OUTLET (optional)
    ------------------------------------------------------- */

    const outletCheck = await validateOutletForWrite(user.tenantId, body.outletId);

    if (!outletCheck.ok) {
      return err(outletCheck.error, 400);
    }

    const outletId = outletCheck.outlet ? outletCheck.outlet.id : null;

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
          "membershipDiscount",
          "membershipPlanId",
          "membershipId",
          "membershipApplied",
          "membershipItems",
          "membershipEligibleAmount",
          "createdAt"
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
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
        membershipDiscount,
        membershipPlanId,
        membershipRunId,
        membershipApplied,
        jsonValue(membershipItems),
        membershipEligibleAmount,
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
     * Membership usage is NOT recorded here — the discounted amount is
     * consumed from the member's balance only when the order is marked
     * completed (see business/orders/[id] PATCH).
     */

    // Record the create event (best-effort, never blocks the response).
    await logOrderEvent({
      tenantId: user.tenantId,
      orderId,
      eventType: "created",
      summary: `Record created (${mode})${assignedStaffId ? " — staff assigned" : ""}${membershipDiscount > 0 ? ` — membership discount ₹${membershipDiscount}` : ""}`,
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

    return json({ success: true, order: orderRows[0] || null }, 201);
  } catch (error) {
    console.error("Business order creation error:", error);
    return json({ error: "Failed to create record" }, 500);
  }
}
