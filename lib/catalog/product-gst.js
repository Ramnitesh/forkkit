import { normalizeGstRate } from "@/lib/orders/gst/gst-calc";

/*
 * A product's GST fields. Each is optional: no rate means "use the business
 * default", no inclusive flag means "use the business setting".
 *
 * Reads only the keys present on `body` (so a partial update leaves the rest
 * alone) and answers { values } with the cleaned ones, or { error }.
 */
export function readProductGst(body) {
  const values = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(body, key);

  if (has("gstRate")) {
    const raw = body.gstRate;

    if (raw === null || raw === undefined || raw === "") {
      values.gstRate = null;
    } else {
      const rate = Number(raw);

      if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
        return { error: "GST rate must be between 0 and 100." };
      }

      values.gstRate = normalizeGstRate(rate);
    }
  }

  if (has("hsnSac")) {
    const code = String(body.hsnSac ?? "").replace(/\s+/g, "");

    if (code && !/^\d{4,8}$/.test(code)) {
      return { error: "HSN / SAC must be 4 to 8 digits." };
    }

    values.hsnSac = code || null;
  }

  if (has("taxInclusive")) {
    values.taxInclusive =
      body.taxInclusive === null || body.taxInclusive === undefined || body.taxInclusive === ""
        ? null
        : body.taxInclusive === true || body.taxInclusive === "true";
  }

  return { values };
}
