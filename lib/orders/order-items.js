/*
   ORDER ITEM SHAPE

   Every order line - checkout orders, tenant-created records and online
   bookings alike - is stored as:

     { name, qty (integer >= 1), unitPrice (number >= 0), ... }

   `qty` and `unitPrice` are what the bill arithmetic reads
   (`unitPrice * qty`), and both consumers that render a line read `qty`
   for the count. A line missing either of them therefore does not fail -
   it prices at zero and counts as nothing, which is the worst possible
   way for a ₹499 appointment to be wrong.

   That is exactly what the booking route used to write: it stored the
   submitted service verbatim, as `{ id, name, price, duration }`. The
   customer's history printed "undefined × Haircut & Styling", the
   business side recomputed the subtotal as ₹0 from the absent
   `unitPrice`/`qty`, read "nothing owing" and completed the record -
   invoice, stock deduction and loyalty award included - without anyone
   touching it.

   One helper, used on the way OUT of the database (so rows written by
   older builds price correctly) and on the way IN through the order
   edit path (so an edit cannot silently zero a legacy line), rather
   than four slightly different local copies that drift apart.
*/

/** Is this value usable as a line quantity? Whole numbers, at least 1. */
function normalizeQty(value) {
  const qty = Math.floor(Number(value));

  return Number.isFinite(qty) && qty >= 1 ? qty : 1;
}

/**
 * Unit price for a line.
 *
 * `unitPrice` is the canonical key; `price` is the shape the booking
 * route used to store, so an absent OR zero `unitPrice` falls through
 * to it rather than being read as a free line - the order edit path
 * used to write `unitPrice: 0` straight over a ₹499 booking while
 * leaving the original `price` beside it, and that row has to price
 * correctly too. Negative prices are clamped: the server has never
 * accepted them, and a line below zero would take money off the bill.
 */
function normalizeUnitPrice(unitPrice, price) {
  const resolved = Number(unitPrice) || Number(price) || 0;

  return Number.isFinite(resolved) && resolved > 0 ? resolved : 0;
}

/*
 * The lines a bill or invoice lists. A free table, room or chair is stored on
 * the order so the booking keeps it, but there is nothing to bill for it.
 */
export function billableItems(items) {
  return (Array.isArray(items) ? items : []).filter(
    (item) =>
      !(item?._resource || item?.resourceId) || Number(item.unitPrice || item.price || 0) > 0,
  );
}

/** Normalize one order line. Non-object entries become empty lines. */
export function normalizeOrderItem(item) {
  const source = item && typeof item === "object" ? item : {};

  return {
    ...source,
    name: String(source.name || "").trim(),
    qty: normalizeQty(source.qty),
    unitPrice: normalizeUnitPrice(source.unitPrice, source.price),
  };
}

/**
 * Normalize a whole stored item list.
 *
 * Returns [] for anything that is not an array, so callers can read
 * `items` without first deciding whether the column held NULL.
 */
export function normalizeOrderItems(items) {
  return Array.isArray(items) ? items.map(normalizeOrderItem) : [];
}
