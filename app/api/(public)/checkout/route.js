import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "@/lib/mongodb";
import { formatDateTime } from "@/lib/utils";

import { json, err, jsonValue } from "@/api/_lib/helpers";

/** POST /api/checkout — customer order that notifies the business via WhatsApp. */
export async function POST(request) {
  const db = getDb();

  await ensureSchema();

  const body = await request.json();

  const {
    tenantSlug,
    customer,
    mode,
    scheduledAt,
    occasion,
    cakeMessage,
    notes,
    items,
  } = body;

  if (
    !tenantSlug ||
    !customer?.phone ||
    !Array.isArray(items) ||
    !items.length
  ) {
    return err("missing required fields", 400);
  }

  if (mode === "dine-in" && !customer?.tableNumber) {
    return err("table number is required", 400);
  }

  const { rows: tenantRows } = await db.query(
    `
      SELECT
        id,
        name,
        "deliveryFee",
        "minOrder",
        "whatsappNumber",
        template
      FROM tenants
      WHERE slug=$1
    `,
    [tenantSlug],
  );

  const tenant = tenantRows[0];

  if (!tenant) {
    return err("tenant not found", 404);
  }

  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 0),
    0,
  );

  const deliveryFee =
    mode === "delivery" ? Number(tenant.deliveryFee || 0) : 0;

  const total = subtotal + deliveryFee;

  if (mode === "delivery" && subtotal < Number(tenant.minOrder || 0)) {
    return err(`Minimum order is ₹${tenant.minOrder}`, 400);
  }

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
      VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,
        $9,$10,$11,$12,$13,$14,$15
      )
    `,
    [
      orderId,
      tenant.id,
      tenantSlug,
      jsonValue(customer),
      mode,
      scheduledAt || null,
      occasion || null,
      cakeMessage || null,
      notes || null,
      jsonValue(items),
      subtotal,
      deliveryFee,
      total,
      "pending",
      new Date().toISOString(),
    ],
  );

  const lines = [];
  const isSalon = tenant.template === "salon";

  lines.push(
    isSalon
      ? `📅 *New Appointment #${orderId.slice(0, 8).toUpperCase()}*`
      : `🎉 *New Order #${orderId.slice(0, 8).toUpperCase()}*`,
  );

  lines.push("");

  lines.push(`👋 *Hi ${tenant.name}!*`);

  lines.push("");

  if (mode === "delivery") {
    lines.push(`📍 ${customer.address || "-"}`);

    lines.push(`🔗 ${customer.googleMapsUrl || "-"}`);
  }

  if (mode === "dine-in") {
    lines.push(`🪑 *Table Number:* ${customer.tableNumber || "-"}`);
  }

  const modeLabel =
    mode === "delivery"
      ? "Delivery"
      : mode === "dine-in"
        ? "Dine-in"
        : mode === "appointment"
          ? "Appointment"
          : "Pickup";

  const modeIcon = isSalon
    ? "💆"
    : mode === "delivery"
      ? "🚚"
      : mode === "dine-in"
        ? "🍽️"
        : "🏪";

  lines.push(
    `${modeIcon} *${isSalon ? "Booking" : "Mode"}:* ${isSalon ? "Appointment" : modeLabel}`,
  );

  if (scheduledAt) {
    lines.push(`🕐 *Scheduled:* ${formatDateTime(scheduledAt)}`);
  }

  if (occasion) {
    lines.push(`🎉 *Occasion:* ${occasion}`);
  }

  lines.push("");
  lines.push(isSalon ? "💆 *Services:*" : "🍽️ *Items:*");

  for (const item of items) {
    const options = [];

    if (item.variantLabel) {
      options.push(`📏 ${item.variantLabel}`);
    }

    if (Array.isArray(item.addons) && item.addons.length) {
      options.push(`➕ ${item.addons.map((addon) => addon.name).join(", ")}`);
    }

    lines.push(`🔹 *${item.qty} × ${item.name}*`);

    for (const option of options) {
      lines.push(`   ${option}`);
    }

    if (item.cakeMessage) {
      lines.push(`   💬 ${item.cakeMessage}`);
    }

    lines.push(
      `   💰 ₹${(
        Number(item.unitPrice || 0) * Number(item.qty || 0)
      ).toLocaleString("en-IN")}`,
    );
  }

  lines.push("");

  lines.push(
    isSalon
      ? `🧾 Services total: ₹${subtotal.toLocaleString("en-IN")}`
      : `🧾 Subtotal: ₹${subtotal.toLocaleString("en-IN")}`,
  );

  if (deliveryFee) {
    lines.push(`🚚 Delivery: ₹${deliveryFee.toLocaleString("en-IN")}`);
  }

  lines.push(`💰 *TOTAL: ₹${total.toLocaleString("en-IN")}*`);

  if (notes) {
    lines.push("");
    lines.push("📝 *Customer Notes*");
    lines.push(notes);
  }

  lines.push("");
  lines.push("✨ *Looking forward to it! Thank you!*");

  const message = lines.join("\n");

  const whatsappUrl =
    `https://wa.me/91${tenant.whatsappNumber}` +
    `?text=${encodeURIComponent(message)}`;

  return json({
    orderId,
    whatsappUrl,
    message,
    total,
  });
}