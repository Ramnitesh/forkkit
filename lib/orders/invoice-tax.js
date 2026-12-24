/*
 * Turns a finished order into the tax side of an invoice: document type,
 * per-line GST, CGST/SGST/IGST and the rate-wise breakup.
 *
 * The customer has already paid `order.total`, so the invoice must add up to
 * it. The order may have been priced with the old flat register rate, or with
 * no tax at all; we try the tenant's pricing mode first, then the mode the order
 * was actually charged in, and as a last resort carry the difference as a
 * round-off, so a bill is never invented or lost.
 */

import { gstLinesFromItems } from "./gst/gst-lines.js";
import { computeGst, effectiveRate } from "./gst/gst-calc.js";
import { resolveDocType } from "./gst/doc-type.js";
import { isIntraState, resolvePlaceOfSupply } from "./gst/place-of-supply.js";

const money = (value) => Math.round((Number(value) || 0) * 100) / 100;

/**
 * @param {object} args
 * @param {object} args.order       orders row (items, subtotal, deliveryFee, taxRate, taxAmount, total, docTypeOverride, buyerGstin, placeOfSupply)
 * @param {object} args.settings    normalized tenant tax settings
 * @param {boolean} args.gstAllowed tenant's plan includes GST invoicing
 * @param {Map<string, {gstRate:number|null, hsnSac:string, taxInclusive:boolean|null}>} [args.products]
 * @param {{gstin?:string, stateCode?:string}} [args.customer]
 */
export function buildInvoiceTax({ order, settings, gstAllowed = true, products = new Map(), customer = {} }) {
  const registered = Boolean(settings.gstRegistered && gstAllowed);
  const composition = registered && settings.composition;
  const total = money(order.total);

  const buyerGstin = order.buyerGstin || customer.gstin || "";
  const placeOfSupply =
    order.placeOfSupply ||
    resolvePlaceOfSupply({
      sellerState: settings.stateCode,
      buyerGstin,
      buyerState: customer.stateCode,
    });
  const intraState = isIntraState(settings.stateCode, placeOfSupply);

  const lines = gstLinesFromItems(order.items, products);

  const discount = Math.max(
    0,
    money(order.subtotal) + money(order.deliveryFee) + money(order.taxAmount) - total,
  );

  const base = {
    lines,
    discount,
    deliveryFee: money(order.deliveryFee),
    registered: registered && !composition,
    intraState,
  };

  const orderTax = Number(order.taxAmount) > 0;
  const attempts = [
    { pricesIncludeTax: settings.pricesIncludeTax, defaultRate: settings.defaultGstRate },
    orderTax
      ? { pricesIncludeTax: false, defaultRate: Number(order.taxRate) || settings.defaultGstRate }
      : { pricesIncludeTax: true, defaultRate: settings.defaultGstRate },
  ];

  let result = null;
  let used = attempts[0];

  for (const attempt of attempts) {
    const candidate = computeGst({ ...base, ...attempt });

    result ??= candidate;
    used = result === candidate ? used : attempt;

    if (Math.abs(candidate.total - total) <= 0.05) {
      result = candidate;
      used = attempt;
      break;
    }
  }

  const roundOff = money(total - (result.taxableValue + result.taxAmount));

  const docType = resolveDocType({
    registered,
    composition,
    override: order.docTypeOverride,
    hasTaxableLines: result.hasTaxableLines,
    defaultDocType: settings.defaultDocType,
  });

  /* A receipt or bill of supply carries no GST, whatever the lines say. */
  const taxed = docType === "tax_invoice";

  return {
    docType,
    placeOfSupply: placeOfSupply || null,
    buyerGstin,
    pricesIncludeTax: used.pricesIncludeTax,
    lines: result.rows,
    taxableValue: taxed ? result.taxableValue : total,
    cgst: taxed ? result.cgst : 0,
    sgst: taxed ? result.sgst : 0,
    igst: taxed ? result.igst : 0,
    taxAmount: taxed ? result.taxAmount : 0,
    taxRate: taxed ? effectiveRate(result) : 0,
    roundOff: taxed ? roundOff : 0,
    taxBreakup: taxed ? result.breakup : [],
    total,
  };
}
