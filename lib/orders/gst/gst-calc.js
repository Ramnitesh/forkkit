/*
 * Pure GST maths for one bill. No I/O, so it is shared by order creation,
 * the POS quote and invoice generation, and covered by unit tests.
 *
 * Money is rounded to paise at the line level (taxable value and tax per
 * line), then summed, so the printed lines always add up to the printed
 * total. Order-level discounts are apportioned across lines by value
 * (the last line takes the rounding remainder); delivery is its own line.
 */

const money = (value) => {
  const number = Number(value);

  return Number.isFinite(number) ? Math.round(number * 100) / 100 : 0;
};

export const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28];

export function normalizeGstRate(value, fallback = 0) {
  if (value === null || value === undefined || value === "") return fallback;

  const number = Number(value);

  return Number.isFinite(number) ? Math.min(100, Math.max(0, money(number))) : fallback;
}

/** Product rate, else tenant default. A product rate of 0 is a real rate. */
export function resolveLineRate(lineRate, defaultRate) {
  return normalizeGstRate(lineRate, normalizeGstRate(defaultRate, 0));
}

function splitTax(tax, intraState) {
  if (!intraState) return { cgst: 0, sgst: 0, igst: tax };

  const cgst = money(tax / 2);

  return { cgst, sgst: money(tax - cgst), igst: 0 };
}

/**
 * @param {object} input
 * @param {Array<{ amount:number, gstRate?:number|null, hsnSac?:string,
 *   taxInclusive?:boolean|null, name?:string }>} input.lines amount = qty * unit price
 * @param {number} [input.discount] membership + manual + points, taken off the lines
 * @param {number} [input.deliveryFee]
 * @param {number} [input.deliveryGstRate]
 * @param {boolean} [input.registered] false -> no tax anywhere
 * @param {boolean} [input.intraState] CGST+SGST when true, IGST when false
 * @param {boolean} [input.pricesIncludeTax] tenant default for lines without an override
 * @param {number} [input.defaultRate]
 * @param {boolean} [input.roundTotal] round the grand total to a whole rupee
 */
export function computeGst({
  lines = [],
  discount = 0,
  deliveryFee = 0,
  deliveryGstRate,
  registered = true,
  intraState = true,
  pricesIncludeTax = false,
  defaultRate = 0,
  roundTotal = false,
} = {}) {
  const gross = lines.map((line) => Math.max(0, money(line.amount)));
  const grossSum = money(gross.reduce((a, b) => a + b, 0));
  const totalDiscount = Math.min(grossSum, Math.max(0, money(discount)));

  let discountLeft = totalDiscount;

  const toRow = (base, index, last) => {
    const share = last
      ? discountLeft
      : Math.min(discountLeft, money(grossSum ? (totalDiscount * gross[index]) / grossSum : 0));

    discountLeft = money(discountLeft - share);

    return money(base - share);
  };

  const rows = lines.map((line, index) => {
    const net = toRow(gross[index], index, index === lines.length - 1);
    const rate = registered ? resolveLineRate(line.gstRate, defaultRate) : 0;
    const inclusive = typeof line.taxInclusive === "boolean" ? line.taxInclusive : pricesIncludeTax;

    return buildRow({ line, net, rate, inclusive, intraState });
  });

  const fee = Math.max(0, money(deliveryFee));

  if (fee > 0) {
    const rate = registered
      ? normalizeGstRate(deliveryGstRate, normalizeGstRate(defaultRate, 0))
      : 0;

    rows.push(
      buildRow({
        line: { name: "Delivery", hsnSac: "" },
        net: fee,
        rate,
        inclusive: pricesIncludeTax,
        intraState,
        delivery: true,
      }),
    );
  }

  const sum = (key) => money(rows.reduce((total, row) => total + row[key], 0));

  const taxableValue = sum("taxable");
  const cgst = sum("cgst");
  const sgst = sum("sgst");
  const igst = sum("igst");
  const taxAmount = money(cgst + sgst + igst);
  const exact = money(taxableValue + taxAmount);

  /* Tax charged on top of the price (not inside it): what orders.taxAmount stores. */
  const added = rows.filter((row) => !row.inclusive);
  const addedTax = money(added.reduce((total, row) => total + row.tax, 0));
  const addedTaxable = money(added.reduce((total, row) => total + row.taxable, 0));
  const total = roundTotal ? Math.round(exact) : exact;

  return {
    rows,
    taxableValue,
    cgst,
    sgst,
    igst,
    taxAmount,
    addedTax,
    addedRate: addedTaxable > 0 ? money((addedTax / addedTaxable) * 100) : 0,
    discount: totalDiscount,
    roundOff: money(total - exact),
    total,
    breakup: summarizeByRate(rows),
    hasTaxableLines: rows.some((row) => row.rate > 0),
  };
}

function buildRow({ line, net, rate, inclusive, intraState, delivery = false }) {
  const taxable = inclusive && rate > 0 ? money(net / (1 + rate / 100)) : net;
  const tax = inclusive ? money(net - taxable) : money((taxable * rate) / 100);

  return {
    name: line.name || "",
    hsnSac: line.hsnSac || "",
    rate,
    delivery,
    inclusive: Boolean(inclusive && rate > 0),
    taxable,
    tax,
    total: money(taxable + tax),
    ...splitTax(tax, intraState),
  };
}

/** Rate-wise (and HSN-wise) summary for the invoice footer and GSTR-1 style export. */
export function summarizeByRate(rows) {
  const groups = new Map();

  for (const row of rows) {
    const key = `${row.rate}|${row.hsnSac || ""}`;
    const group = groups.get(key) || {
      rate: row.rate,
      hsnSac: row.hsnSac || "",
      taxable: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      tax: 0,
    };

    group.taxable = money(group.taxable + row.taxable);
    group.cgst = money(group.cgst + row.cgst);
    group.sgst = money(group.sgst + row.sgst);
    group.igst = money(group.igst + row.igst);
    group.tax = money(group.tax + row.tax);
    groups.set(key, group);
  }

  return [...groups.values()].sort((a, b) => a.rate - b.rate);
}

/** The effective blended rate, for the legacy orders.taxRate column. */
export function effectiveRate(result) {
  return result.taxableValue > 0
    ? money((result.taxAmount / result.taxableValue) * 100)
    : 0;
}
