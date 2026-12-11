import { computeOrderPricing } from "@/lib/order-pricing";
import {
  buildProductSelection,
  orderItemOptionSignature,
} from "@/lib/product-options";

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

function toImageUrl(value) {
  if (typeof value === "string") return value.trim() || null;
  if (!value || typeof value !== "object") return null;

  const url = value.url || value.src || value.imageUrl || value.secure_url || "";
  return typeof url === "string" && url.trim() ? url.trim() : null;
}

export function firstImageUrl(value) {
  const arr = parseArray(value);
  if (arr.length > 0) return toImageUrl(arr[0]);

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    // Plain URL string (not a JSON array)
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("/") || trimmed.startsWith("data:")) {
      return trimmed;
    }
  }

  return null;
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
  const selection = buildProductSelection(product, options);

  return {
    lineId: lineId(product.id, selection.variantKey),
    productId: product.id,
    name: product.name,
    baseName: product.name,
    unitPrice: selection.unitPrice,
    qty: 1,
    notes: "",
    image: firstImageUrl(product.images),
    variantLabel: selection.variantLabel,
    variantKey: selection.variantKey,
    variantOptionIds: selection.variantOptionIds,
    addonIds: selection.addonIds,
    addons: selection.addons,
    cakeMessage: selection.cakeMessage,
    diet: selection.diet,
  };
}

/*
 * A resource is bookable rather than a catalog product, but on the
 * register it is also a billable line when the owner has given it a
 * price. Zero-priced resources are still added - a booking/appointment
 * always needs its table/room/chair attached, even when that resource
 * itself does not add to the bill.
 */
export function cartLineFromResource(resource) {
  return {
    lineId: lineId(resource.id),
    productId: resource.id,
    resourceId: resource.id,
    name: resource.name || "Resource",
    baseName: resource.name || "Resource",
    unitPrice: Number(resource.price || 0),
    qty: 1,
    notes: "",
    image: firstImageUrl(resource.images),
    _resource: true,
  };
}

/* The distinct resources currently carried by the cart's resource lines. */
export function resourceIdsFromCart(cart) {
  const ids = [];

  for (const item of Array.isArray(cart) ? cart : []) {
    const resourceId = item?._resource
      ? item.resourceId || item.productId
      : null;

    if (resourceId && !ids.includes(resourceId)) ids.push(resourceId);
  }

  return ids;
}

/*
 * Quantity per resource line. The ids alone cannot express "two of this
 * room", so the same map travels from the register to the order API as it
 * does from the storefront booking page.
 */
export function resourceQuantitiesFromCart(cart) {
  const quantities = {};

  for (const item of Array.isArray(cart) ? cart : []) {
    const resourceId = item?._resource
      ? item.resourceId || item.productId
      : null;

    if (!resourceId) continue;

    quantities[resourceId] =
      (quantities[resourceId] || 0) + Math.max(1, Number(item.qty || 1));
  }

  return quantities;
}

/*
 * How many identical units one resource row represents. `stockQty` is the
 * advertised count (one table, five rooms of the same type); the server
 * re-checks it on every write, so this is only the register's live guard.
 */
export function resourceStockLimit(resource) {
  if (!resource) return 1;

  const stock = Number(resource.stockQty);

  return Number.isFinite(stock) && stock >= 1 ? Math.floor(stock) : 1;
}

/*
 * Units still bookable at the register's chosen date/time. The private
 * availability endpoint subtracts overlapping bookings from `stockQty`; a
 * stale/failed fetch falls back to the advertised total rather than hiding
 * the resource entirely.
 */
export function resourceAvailableLimit(resource, availability = {}) {
  const stock = resourceStockLimit(resource);
  const info = resource?.id ? availability[resource.id] : null;

  if (!info || typeof info.remaining !== "number") return stock;

  return Math.max(0, Math.floor(info.remaining));
}

/* Rebuild a cart line from an order item, preserving its resource marker. */
export function cartLineFromOrderItem(item, index = 0) {
  const source = item || {};
  const productId = source.productId || source.id || `line-${index}`;
  const resourceId = source.resourceId || (source._resource ? productId : null);
  const addons = Array.isArray(source.addons)
    ? source.addons
        .map((addon) => ({
          name: addon?.name || "",
          price: Number(addon?.price || 0),
        }))
        .filter((addon) => addon.name)
    : [];

  return {
    lineId: `${productId}-${index}`,
    productId,
    ...(resourceId ? { resourceId, _resource: true } : {}),
    name: source.name || "Item",
    unitPrice: Number(source.unitPrice || source.price || 0),
    qty: Number(source.qty || 1),
    notes: source.notes || "",
    ...(source.variantId ? { variantId: source.variantId } : {}),
    ...(source.variantKey
      ? { variantKey: source.variantKey }
      : source.variantLabel
        ? { variantKey: source.variantLabel }
        : {}),
    ...(source.variantOptionIds
      ? { variantOptionIds: source.variantOptionIds }
      : {}),
    ...(Array.isArray(source.addonIds) ? { addonIds: source.addonIds } : {}),
    ...(source.variantLabel ? { variantLabel: source.variantLabel } : {}),
    ...(addons.length ? { addons } : {}),
    ...(source.cakeMessage ? { cakeMessage: source.cakeMessage } : {}),
    ...(source.diet ? { diet: source.diet } : {}),
    image: toImageUrl(source.image) || toImageUrl(source.imageUrl) || null,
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
    ...(item.variantKey ? { variantKey: item.variantKey } : {}),
    ...(item.variantOptionIds
      ? { variantOptionIds: item.variantOptionIds }
      : {}),
    ...(Array.isArray(item.addonIds) ? { addonIds: item.addonIds } : {}),
    ...(item.variantLabel ? { variantLabel: item.variantLabel } : {}),
    ...(item.addons?.length ? { addons: item.addons } : {}),
    ...(item.cakeMessage ? { cakeMessage: item.cakeMessage } : {}),
    ...(item.diet ? { diet: item.diet } : {}),
    ...(item._resource
      ? {
          resourceId: item.resourceId || item.productId,
          _resource: true,
        }
      : {}),
  }));
}

export function paymentLabel(method) {
  if (method === "upi") return "UPI";
  if (method === "card") return "Card";
  if (method === "membership") return "Membership";
  if (method === "wallet") return "Wallet";
  if (method === "cash") return "Cash";

  return "Other";
}

const BOOKING_MODES = new Set(["booking", "appointment", "reservation"]);

export function isBookingMode(mode) {
  return BOOKING_MODES.has(String(mode || "").trim().toLowerCase());
}

/** Full register label for a record's mode, e.g. "Appointment" or "Delivery". */
export function recordTypeLabel(mode) {
  const normalized = String(mode || "").trim().toLowerCase();

  if (normalized === "booking") return "Booking";
  if (normalized === "appointment") return "Appointment";
  if (normalized === "reservation") return "Reservation";
  if (normalized === "delivery") return "Delivery";
  if (normalized === "dine-in") return "Dine-in";

  return "Pickup";
}

/**
 * Broad type shown in mixed lists: booking-like modes keep their own label,
 * while every fulfillment mode is grouped under "Order".
 */
export function recordKindLabel(mode) {
  return isBookingMode(mode) ? recordTypeLabel(mode) : "Order";
}
