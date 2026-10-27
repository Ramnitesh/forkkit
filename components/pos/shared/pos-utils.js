import { computeOrderPricing } from "@/lib/order-pricing";

export const inr = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

export function greeting(date = new Date()) {
  const hour = date.getHours();

  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function formatClock(date = new Date()) {
  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function parseArray(value) {
  if (Array.isArray(value)) return value;

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  return [];
}

export function normalizeScanCode(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, "")
    .toLowerCase();
}

export function productMatchesCode(product, code) {
  const value = normalizeScanCode(code);

  if (!value) return false;

  const fields = [product?.barcode, product?.id, product?.sku];

  for (const field of fields) {
    const normalized = normalizeScanCode(field);

    if (!normalized) continue;

    if (normalized === value) return true;
    if (normalized.includes(value) && value.length >= 3) return true;
    if (value.includes(normalized) && normalized.length >= 3) return true;
  }

  return false;
}

export function productPrice(product) {
  const price = Number(product?.price || 0);
  const discount = Number(product?.discountPrice || 0);

  return discount > 0 && discount < price ? discount : price;
}

export function lineId(productId, variantId) {
  return `${productId}::${variantId || "base"}`;
}

export function cartLineFromProduct(product, options = {}) {
  const variant = options.variant || null;
  const addons = options.addons || [];
  const addonTotal = addons.reduce(
    (sum, addon) => sum + Number(addon.price || 0),
    0,
  );
  const basePrice = productPrice(product);
  const unitPrice =
    Number(variant?.price) > 0 ? Number(variant.price) : basePrice;

  return {
    lineId: lineId(product.id, variant?.id),
    productId: product.id,
    name: variant?.name ? `${product.name} · ${variant.name}` : product.name,
    baseName: product.name,
    unitPrice: unitPrice + addonTotal,
    qty: 1,
    notes: "",
    image: parseArray(product.images)[0] || null,
    variantId: variant?.id || null,
    addons,
  };
}

export function cartSubtotal(cart) {
  return cart.reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 0),
    0,
  );
}

export function computeCartPricing({
  cart,
  deliveryFee = 0,
  membershipDiscount = 0,
  manualDiscount = 0,
  taxRate = 0,
}) {
  return computeOrderPricing({
    subtotal: cartSubtotal(cart),
    deliveryFee,
    membershipDiscount,
    manualDiscount,
    taxRate,
  });
}

export function orderItemsFromCart(cart) {
  return cart.map((item) => ({
    productId: item.productId,
    catalogId: item.productId,
    name: item.name,
    qty: Number(item.qty || 1),
    unitPrice: Number(item.unitPrice || 0),
    ...(item.notes ? { notes: item.notes } : {}),
    ...(item.variantId ? { variantId: item.variantId } : {}),
    ...(item.addons?.length ? { addons: item.addons } : {}),
  }));
}

export function paymentLabel(method) {
  if (method === "upi") return "UPI";
  if (method === "card") return "Card";
  if (method === "membership") return "Membership";
  if (method === "cash") return "Cash";

  return "Other";
}
