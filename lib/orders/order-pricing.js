import { computeGst } from "./gst/gst-calc.js";

export function roundMoney(value) {
  const number = Number(value);

  return Number.isFinite(number) ? Math.round(number * 100) / 100 : 0;
}

export function normalizeTaxRate(value, fallback = 0) {
  const number = Number(value);

  if (!Number.isFinite(number)) return fallback;

  return Math.min(100, Math.max(0, roundMoney(number)));
}

export function normalizeManualDiscount(value, maximum = 0) {
  const number = Number(value);

  if (!Number.isFinite(number) || number <= 0) return 0;

  return roundMoney(Math.min(number, Math.max(0, maximum)));
}

export function computeOrderPricing({
  subtotal = 0,
  deliveryFee = 0,
  membershipDiscount = 0,
  manualDiscount = 0,
  taxRate = 0,
  gst = null,
} = {}) {
  const safeSubtotal = roundMoney(Math.max(0, Number(subtotal) || 0));
  const safeDelivery = roundMoney(Math.max(0, Number(deliveryFee) || 0));
  const safeMembership = roundMoney(
    Math.min(
      safeSubtotal,
      Math.max(0, Number(membershipDiscount) || 0),
    ),
  );

  const discount = normalizeManualDiscount(
    manualDiscount,
    safeSubtotal - safeMembership,
  );

  if (gst) {
    return computeGstPricing({
      gst,
      subtotal: safeSubtotal,
      deliveryFee: safeDelivery,
      membershipDiscount: safeMembership,
      manualDiscount: discount,
    });
  }

  const rate = normalizeTaxRate(taxRate);

  const taxable = roundMoney(
    Math.max(0, safeSubtotal - safeMembership - discount),
  );

  const taxAmount = roundMoney((taxable * rate) / 100);

  return {
    subtotal: safeSubtotal,
    deliveryFee: safeDelivery,
    membershipDiscount: safeMembership,
    manualDiscount: discount,
    taxRate: rate,
    taxable,
    taxAmount,
    total: roundMoney(Math.max(0, taxable + safeDelivery + taxAmount)),
  };
}

/*
 * GST-registered business: tax comes from each line's own rate (see
 * lib/orders/gst/order-gst.js), not from one register rate. `taxAmount` is
 * only the tax charged on top of the price; GST inside an inclusive price is
 * already part of the subtotal. `gstApplied` tells the POS to show these
 * figures instead of working them out itself.
 */
function computeGstPricing({ gst, subtotal, deliveryFee, membershipDiscount, manualDiscount }) {
  const result = computeGst({
    lines: gst.lines,
    discount: membershipDiscount + manualDiscount,
    deliveryFee,
    registered: true,
    intraState: gst.intraState,
    pricesIncludeTax: gst.pricesIncludeTax,
    defaultRate: gst.defaultRate,
  });

  return {
    subtotal,
    deliveryFee,
    membershipDiscount,
    manualDiscount,
    taxRate: result.addedRate,
    taxable: roundMoney(Math.max(0, subtotal - membershipDiscount - manualDiscount)),
    taxAmount: result.addedTax,
    total: roundMoney(Math.max(0, result.total)),
    gstApplied: true,
    /* For the register: which rates apply, and tax that is already inside the prices. */
    gstRates: result.breakup
      .filter((group) => group.rate > 0)
      .reduce((list, group) => {
        const found = list.find((entry) => entry.rate === group.rate);

        if (found) found.tax = roundMoney(found.tax + group.tax);
        else list.push({ rate: group.rate, tax: group.tax });

        return list;
      }, []),
    gstIncluded: roundMoney(Math.max(0, result.taxAmount - result.addedTax)),
  };
}
