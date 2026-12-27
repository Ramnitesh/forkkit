export const DOC_TYPES = ["tax_invoice", "bill_of_supply", "receipt", "credit_note"];

export const DOC_TYPE_LABELS = {
  tax_invoice: "Tax Invoice",
  bill_of_supply: "Bill of Supply",
  receipt: "Receipt",
  credit_note: "Credit Note",
};

/* Number-series prefix per document type. */
export const DOC_TYPE_PREFIX = {
  tax_invoice: "INV",
  bill_of_supply: "BOS",
  receipt: "RCP",
  credit_note: "CN",
};

/*
 * An invoice issued before GST invoicing existed: it has the default type
 * "receipt" but charged tax at the old flat register rate. New receipts never
 * carry tax, so this is unambiguous. Such documents keep the heading and the
 * single "GST (x%)" line they were issued with.
 */
export function isLegacyTaxedInvoice(invoice) {
  return (!invoice?.docType || invoice.docType === "receipt") && Number(invoice?.taxAmount) > 0;
}

export function isDocType(value) {
  return DOC_TYPES.includes(value);
}

/**
 * Choose the document for a sale.
 *  - Not GST-registered: Receipt (the existing behaviour).
 *  - Registered, seller picked a type for this order: honoured when allowed.
 *  - Registered, nothing taxable on the bill (all exempt / nil): Bill of Supply,
 *    unless the default "Bill as" setting is Receipt.
 *  - Registered otherwise: Tax Invoice.
 * A composition-scheme seller may never issue a Tax Invoice.
 */
export function resolveDocType({
  registered = false,
  composition = false,
  override = "",
  hasTaxableLines = true,
  defaultDocType = "",
} = {}) {
  if (!registered) return "receipt";

  const wanted = isDocType(override) && override !== "credit_note" ? override : "";

  if (composition) return wanted === "receipt" ? "receipt" : "bill_of_supply";
  if (wanted) return wanted;

  /* Nothing taxable: a Tax Invoice makes no sense, but a Receipt chosen as the
   * business's "Bill as" setting is still honoured. */
  if (!hasTaxableLines) return defaultDocType === "receipt" ? "receipt" : "bill_of_supply";

  return isDocType(defaultDocType) && defaultDocType !== "credit_note"
    ? defaultDocType
    : "tax_invoice";
}
