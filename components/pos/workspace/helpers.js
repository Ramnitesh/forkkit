import { orderItemsFromCart } from "@/components/pos/shared/pos-utils";

export const DEFAULT_TAX_RATE = 0;

/*
 * The modes whose records are reservations/appointments rather than an
 * order behind a counter. Resources only belong on those records.
 * "reservation" is the booking-like spelling older records use.
 */
export const RESOURCE_MODES = ["booking", "appointment", "reservation"];

export const isResourceMode = (value) =>
  RESOURCE_MODES.includes(
    String(value || "")
      .trim()
      .toLowerCase(),
  );

export const pad2 = (n) => String(n).padStart(2, "0");

/*
 * A stored timestamp back into the datetime-local input format, in the
 * browser's own timezone - the same round trip the Orders page makes, so
 * a recalled order's slot reads back exactly what was entered.
 */
export const toLocalInput = (value) => {
  if (!value) return "";

  const d = new Date(value);

  if (Number.isNaN(d.getTime())) return "";

  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(
    d.getHours(),
  )}:${pad2(d.getMinutes())}`;
};

/*
 * The customer and the order's optional details are edited straight into
 * React state. They only reach the server on Save (or an action like KOT /
 * bill / charge, which saves first). Comparing this snapshot with the values
 * carried by the last successful write tells us whether leaving the register
 * or clearing the bill would lose an edit.
 *
 * The status note is deliberately NOT part of this snapshot: no order write
 * except the header's Save persists `trackingNote`, so it has its own
 * dirty check against the saved order below.
 */
export const orderEditSnapshot = (fields = {}) =>
  JSON.stringify({
    mode: fields.mode || "",
    customerId: fields.customer?.id || null,
    customerName: fields.customer?.name || "",
    customerPhone: fields.customer?.phone || "",
    address: String(fields.posAddress || "").trim(),
    schedule: fields.posSchedule || "",
    notes: String(fields.posNotes || "").trim(),
    manualDiscount: Number(fields.manualDiscount || 0),
    taxRate: Number(fields.taxRate || 0),
  });

/*
 * Cart lines carry editor-only fields (like _editingNotes), so snapshot the
 * same product the server receives rather than the raw cart objects.
 */
export const cartSnapshot = (cart = []) =>
  JSON.stringify(orderItemsFromCart(Array.isArray(cart) ? cart : []));

/*
 * Identity used to line a live cart back up with the record it was loaded
 * from. Only price-affecting choices are included (product, variant, add-ons)
 * so editing a line's note does not make it look like a brand new, unpaid
 * line. The register merges by the same product + option shape, so it is
 * stable across add / quantity changes.
 */
export const orderLineMatchKey = (line) => {
  const productId = String(
    line?.productId || line?.catalogId || line?.resourceId || line?.id || "",
  ).trim();

  if (!productId) return "";

  const variant =
    line?.variantKey || line?.variantLabel || line?.variantId || "";
  const addons = (Array.isArray(line?.addons) ? line.addons : [])
    .map((addon) => `${addon?.name || ""}:${Number(addon?.price || 0)}`)
    .sort()
    .join(",");

  return `${productId}::${variant}::${addons}`;
};
