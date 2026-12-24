/*
 * GST inputs for pricing an order, loaded once per request.
 *
 * Returns null when the business does not charge GST (not registered,
 * composition scheme, or a plan without GST invoicing). Callers then keep the
 * old behaviour: a flat register `taxRate`, or none.
 *
 * Otherwise the order's tax comes from each line's own rate:
 * product rate, else the business default. `orders.taxAmount` holds only tax
 * charged on top of the price; tax already inside a GST-inclusive price is
 * not added again (the invoice backs it out of the total).
 */

import { gstLinesFromItems } from "./gst-lines.js";
import { tenantHasInvoices } from "../invoices.js";
import { normalizeTaxSettings } from "./tax-settings.js";
import { isIntraState, resolvePlaceOfSupply } from "./place-of-supply.js";

/** The catalog's GST fields for the products on an order, by product id. */
export async function loadProductTax(db, tenantId, items) {
  const ids = [...new Set(items.map((item) => String(item.productId || item.catalogId || "")).filter(Boolean))];

  if (!ids.length) return new Map();

  const { rows } = await db.query(
    `
      SELECT id, "gstRate", "hsnSac", "taxInclusive"
      FROM products
      WHERE "tenantId" = $1 AND id = ANY($2::text[])
    `,
    [tenantId, ids],
  );

  return new Map(rows.map((row) => [row.id, row]));
}

/**
 * @param {object} args
 * @param {object} args.db
 * @param {string} args.tenantId
 * @param {object[]} args.items   normalized order items
 * @param {string} [args.customerId]
 */
export async function loadGstContext({ db, tenantId, items, customerId = null }) {
  const { rows: tenantRows } = await db.query(
    `SELECT "taxSettings" FROM tenants WHERE id = $1 LIMIT 1`,
    [tenantId],
  );

  const settings = normalizeTaxSettings(tenantRows[0]?.taxSettings);

  if (!settings.gstRegistered || settings.composition) return null;
  if (!(await tenantHasInvoices(tenantId))) return null;

  const [products, customerRows] = await Promise.all([
    loadProductTax(db, tenantId, items),
    customerId
      ? db.query(
          `SELECT gstin, "stateCode" FROM customers WHERE id = $1 AND "tenantId" = $2 LIMIT 1`,
          [customerId, tenantId],
        )
      : Promise.resolve({ rows: [] }),
  ]);

  const customer = customerRows.rows[0] || {};
  const placeOfSupply = resolvePlaceOfSupply({
    sellerState: settings.stateCode,
    buyerGstin: customer.gstin,
    buyerState: customer.stateCode,
  });

  return {
    lines: gstLinesFromItems(items, products),
    defaultRate: settings.defaultGstRate,
    pricesIncludeTax: settings.pricesIncludeTax,
    intraState: isIntraState(settings.stateCode, placeOfSupply),
  };
}
