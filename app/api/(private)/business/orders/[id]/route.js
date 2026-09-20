import { getDb, ensureSchema } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requireAuth, BUSINESS_WRITE_ROLES } from "@/api/_lib/auth";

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

/**
 * PATCH /api/business/orders/:id — tenant edits an order/booking
 * (items & prices, status, payment type / amount / status).
 */
export async function PATCH(request, { params }) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

  if (error) return error;

  const { id: orderId } = await params;

  if (!orderId) {
    return err("Order id is required", 400);
  }

  const body = await request.json();

  const setParts = [];
  const values = [];
  let index = 1;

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
        SELECT "deliveryFee", "tenantId"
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
    const total = subtotal + deliveryFee;

    setParts.push(`"items"=$${index++}::jsonb`);
    values.push(JSON.stringify(normalizedItems));

    setParts.push(`"subtotal"=$${index++}`);
    values.push(subtotal);

    setParts.push(`"total"=$${index++}`);
    values.push(total);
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
  }

  /* -------------------------------------------------------
     PAYMENT
  ------------------------------------------------------- */

  if (body.paymentType !== undefined) {
    setParts.push(`"paymentType"=$${index++}`);
    values.push(String(body.paymentType || "").trim());
  }

  if (body.paymentAmount !== undefined) {
    const amount = Number(body.paymentAmount);

    if (Number.isNaN(amount) || amount < 0) {
      return err("Invalid payment amount", 400);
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

    setParts.push(`"paymentStatus"=$${index++}`);
    values.push(paymentStatus);
  }

  if (!setParts.length) {
    return err("Nothing to update", 400);
  }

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

  const { rows: orderRows } = await db.query(
    `
      ${ORDER_PROJECTION}
      WHERE id=$1 AND "tenantId"=$2
    `,
    [orderId, user.tenantId],
  );

  return json({
    success: true,
    order: orderRows[0] || null,
  });
}