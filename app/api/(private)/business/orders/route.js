import { v4 as uuid } from "uuid";

import { ensureSchema, getDb } from "@/lib/mongodb";

import { json, err, jsonValue } from "@/api/_lib/helpers";
import { requireAuth, BUSINESS_WRITE_ROLES } from "@/api/_lib/auth";
import { supportsDelivery } from "@/lib/business-capabilities";
import { getEffectiveTenantSubscription } from "@/lib/subscription";

const ORDER_PROJECTION = `
  SELECT
    id,
    "tenantId",
    "tenantSlug",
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
  const { user, error } = await requireAuth(request);

  if (error) return error;

  try {
    await ensureSchema();
    const db = getDb();
    const { rows: orders } = await db.query(
      `
        SELECT
          id,
          "tenantId",
          "tenantSlug",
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
          "createdAt"
        FROM orders
        WHERE "tenantId" = $1
        ORDER BY "createdAt" DESC
        LIMIT 100
      `,
      [user.tenantId],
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
  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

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

    const total = subtotal + deliveryFee;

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
       INSERT
    ------------------------------------------------------- */

    const orderId = uuid();

    await db.query(
      `
        INSERT INTO orders (
          id,
          "tenantId",
          "tenantSlug",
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
          "createdAt"
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
      `,
      [
        orderId,
        tenant.id,
        tenant.slug,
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

    return json({ success: true, order: orderRows[0] || null }, 201);
  } catch (error) {
    console.error("Business order creation error:", error);
    return json({ error: "Failed to create record" }, 500);
  }
}
