import { isDocType } from "./doc-type.js";
import { isValidGstin, normalizeGstin } from "./gstin.js";

/*
 * What the counter chose for this bill: which document to issue, and the
 * buyer's GSTIN for a business customer. Both are optional; blank means
 * "decide automatically from the business's GST settings".
 *
 * Reads only the keys present on `body`, so a partial order update leaves the
 * other one alone. Answers { values } with cleaned columns, or { error }.
 */
export function readBillAs(body) {
  const values = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(body, key);

  if (has("docTypeOverride")) {
    const raw = String(body.docTypeOverride ?? "").trim();

    if (raw && (!isDocType(raw) || raw === "credit_note")) {
      return { error: "Choose Tax Invoice, Bill of Supply or Receipt" };
    }

    values.docTypeOverride = raw || null;
  }

  if (has("buyerGstin")) {
    const gstin = normalizeGstin(body.buyerGstin);

    if (gstin && !isValidGstin(gstin)) return { error: "The customer GSTIN is not valid" };

    values.buyerGstin = gstin || null;
  }

  return { values };
}
