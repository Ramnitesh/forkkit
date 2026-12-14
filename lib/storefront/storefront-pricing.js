/*
 * The price of what a shopper is ordering, taken from the catalog. The browser
 * says which product, options and quantity; it never decides the price or the
 * name. Used by POST /api/checkout and POST /api/booking. Staff routes keep
 * their own pricing, because staff may set a price.
 */
import {
  addonKeyForIndex,
  buildProductSelection,
  hasCompleteVariantOptionIds,
} from "@/lib/catalog/product-options";
import { sanitizeVariants } from "@/lib/catalog/product-sync";
import {
  sanitizeVariantCombinations,
  usesVariantCombinations,
} from "@/lib/catalog/variant-combinations";

const idOf = (item) => String(item?.productId || item?.catalogId || item?.id || "").trim();
const lower = (value) => String(value || "").trim().toLowerCase();

const unavailable = (item) => ({
  ok: false,
  status: 409,
  code: "item_unavailable",
  error: `"${String(item?.name || "This item")}" is no longer available. Please update your cart.`,
});

const reselect = (product) => ({
  ok: false,
  status: 400,
  code: "variant_combination_unavailable",
  error: `Please reselect the options for ${product.name}.`,
});

async function loadProducts(db, tenantId, items) {
  const { rows } = await db.query(
    `
      SELECT id, name, price, "discountPrice", available, variants,
             "variantCombinations", "variantPricingMode", addons, diet
      FROM products
      WHERE "tenantId" = $1
        AND id = ANY($2::text[])
    `,
    [tenantId, items.map(idOf).filter(Boolean)],
  );
  return new Map(rows.map((row) => [String(row.id), row]));
}

/*
 * The add-ons the line asks for, matched by name (ids are positions, which move
 * when the list is edited). Returns null if one is no longer offered.
 */
function chosenAddons(product, item) {
  const offered = Array.isArray(product.addons) ? product.addons : [];
  const names = (Array.isArray(item.addons) ? item.addons : []).map((addon) => lower(addon?.name)).filter(Boolean);
  const wantedIds = names.length ? [] : (Array.isArray(item.addonIds) ? item.addonIds : []).map(String);
  const chosen = {};

  for (const name of names) {
    const index = offered.findIndex((addon, i) => lower(addon?.name) === name && !chosen[addonKeyForIndex(addon, i)]);
    if (index < 0) return null;
    chosen[addonKeyForIndex(offered[index], index)] = true;
  }
  for (const id of wantedIds) {
    if (!offered.some((addon, i) => String(addonKeyForIndex(addon, i)) === id)) return null;
    chosen[id] = true;
  }
  return chosen;
}

function priceLine(product, item) {
  const variants = sanitizeVariants(product.variants);
  const variantCombinations = sanitizeVariantCombinations(product.variantCombinations, variants);
  const matrix = usesVariantCombinations(product);
  const optionIds = item.variantOptionIds || {};

  /* A line naming options must name ones that still exist. A line naming none
     (quick add) gets the first of each, which adds nothing to the price. */
  const namesOptions = matrix || Boolean(item.variantLabel) || Object.keys(optionIds).length > 0;
  if (namesOptions && !hasCompleteVariantOptionIds(variants, optionIds)) return reselect(product);

  const addons = chosenAddons(product, item);
  if (!addons) return reselect(product);

  const selection = buildProductSelection(
    { ...product, variants, variantCombinations },
    { variantOptionIds: optionIds, selectedAddons: addons, message: item.cakeMessage },
  );
  if (!selection.combinationAvailable) return reselect(product);

  return {
    ok: true,
    item: {
      ...item,
      name: product.name,
      unitPrice: selection.unitPrice,
      price: selection.unitPrice,
      variantLabel: selection.variantLabel,
      variantKey: selection.variantKey,
      variantOptionIds: selection.variantOptionIds,
      addonIds: selection.addonIds,
      addons: selection.addons,
      cakeMessage: selection.cakeMessage,
      diet: item.diet ?? selection.diet,
    },
  };
}

function priceWith(products, item) {
  const product = products.get(idOf(item));
  if (!product || product.available === false) return unavailable(item);
  return priceLine(product, item);
}

/* Returns { ok, items } or { ok: false, error, status, code }. */
export async function priceCartItems(db, tenantId, items) {
  const products = await loadProducts(db, tenantId, items);
  const priced = [];

  for (const item of items) {
    const qty = Number(item.qty);
    if (!Number.isInteger(qty) || qty < 1) {
      return { ok: false, status: 400, code: "invalid_quantity", error: "Invalid item quantity" };
    }
    const result = priceWith(products, item);
    if (!result.ok) return result;
    priced.push({ ...result.item, qty });
  }

  return { ok: true, items: priced };
}

/*
 * A booking's one service. A stay sends its room here as a placeholder, which
 * the route replaces with lines priced from the room itself, so `isRoom` lets
 * that through at no price.
 */
export async function priceBookingService(db, tenantId, service, { isRoom = false } = {}) {
  const products = await loadProducts(db, tenantId, [service]);

  if (!products.has(idOf(service)) && isRoom) {
    return { ok: true, service: { ...service, price: 0, unitPrice: 0 } };
  }

  const result = priceWith(products, service);
  return result.ok ? { ok: true, service: result.item } : result;
}
