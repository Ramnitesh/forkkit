/*
 * The WhatsApp message a storefront order sends to the business, and the amount
 * still to be paid. Used by POST /api/checkout.
 */
import { formatDateTime } from "../utils.js";
import { isServiceTemplate } from "../catalog/product-types.js";

export function buildCheckoutMessage({
  tenant,
  orderId,
  mode,
  customer,
  customerDetails,
  deliveryEvaluation,
  scheduledAtValue,
  paymentMethodValue,
  onlinePayment,
  occasion,
  notes,
  items,
  subtotal,
  deliveryFee,
  membershipDiscount,
  pointsDiscount,
  walletApplied,
  couponBonusApplied,
  total,
}) {
  const lines = [];
  const isSalon = isServiceTemplate(tenant.template);

  lines.push(
    isSalon
      ? `📅 *New Appointment #${orderId.slice(0, 8).toUpperCase()}*`
      : `🎉 *New Order #${orderId.slice(0, 8).toUpperCase()}*`,
  );

  lines.push("");

  lines.push(`👋 *Hi ${tenant.name}!*`);

  lines.push("");

  if (mode === "delivery") {
    lines.push(`📍 ${customerDetails.address || "-"}`);

    if (deliveryEvaluation?.pin) {
      lines.push(`📮 PIN: ${deliveryEvaluation.pin}`);
    }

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

  if (scheduledAtValue) {
    lines.push(`🕐 *Scheduled:* ${formatDateTime(scheduledAtValue)}`);
  }

  if (paymentMethodValue === "cod") {
    lines.push(`💵 *Payment:* Cash on delivery`);
  }

  if (onlinePayment) {
    lines.push(`💳 *Payment:* Online (pending confirmation)`);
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

  if (membershipDiscount > 0) {
    lines.push(
      `👑 Membership discount (-₹${membershipDiscount.toLocaleString("en-IN")})`,
    );
  }

  if (pointsDiscount > 0) {
    lines.push(
      `⭐ Points redeemed (-${pointsDiscount.toLocaleString("en-IN")})`,
    );
  }

  if (walletApplied > 0) {
    lines.push(
      `💳 Paid from wallet: ₹${walletApplied.toLocaleString("en-IN")}`,
    );
  }

  /* Named separately so the tenant can see a coupon bonus came off an
     order they were never told about, and so the customer recognises where
     the reduction came from. */
  if (couponBonusApplied > 0) {
    lines.push(
      `🎁 Coupon bonus applied: -₹${couponBonusApplied.toLocaleString("en-IN")}`,
    );
  }

  /*
   * total is already the discounted total (membership discount was
   * subtracted above), so only points and wallet remain to settle.
   */
  const amountDue = Math.max(0, total - pointsDiscount - walletApplied);

  lines.push(`💰 *TOTAL: ₹${total.toLocaleString("en-IN")}*`);

  if (amountDue > 0) {
    lines.push(`✅ *Payable: ₹${amountDue.toLocaleString("en-IN")}*`);
  }

  if (notes) {
    lines.push("");
    lines.push("📝 *Customer Notes*");
    lines.push(notes);
  }

  lines.push("");
  lines.push("✨ *Looking forward to it! Thank you!*");

  const message = lines.join("\n");

  return { message, amountDue };
}
