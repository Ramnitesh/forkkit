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
