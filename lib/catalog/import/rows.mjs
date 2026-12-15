/*
 * One row of a bulk product import, shared by the upload screen and the server:
 * reading spreadsheet columns, and saying what is wrong with a row.
 */
export const MAX_IMPORT_ROWS = 500;

export const ROW_FIELDS = [
  "name",
  "category",
  "price",
  "discountPrice",
  "description",
  "diet",
  "stockQty",
  "barcode",
  "sku",
];

/* Headings a spreadsheet may use for each field, compared without spaces or case. */
const COLUMN_ALIASES = {
  name: ["name", "item", "itemname", "product", "productname", "particulars", "service", "servicename"],
  category: ["category", "categoryname", "group"],
  price: ["price", "mrp", "rate", "amount"],
  discountPrice: ["discountprice", "offerprice", "saleprice", "sellingprice"],
  description: ["description", "details"],
  diet: ["diet", "vegnonveg", "type", "gender"],
  stockQty: ["stockqty", "stock", "qty", "quantity"],
  barcode: ["barcode", "ean", "upc"],
  sku: ["sku", "skucode", "itemcode", "productcode"],
};

const text = (value) => String(value ?? "").trim();

const headerKey = (value) => text(value).toLowerCase().replace(/[^a-z]/g, "");

function fieldForHeader(header) {
  const key = headerKey(header);
  return Object.keys(COLUMN_ALIASES).find((field) => COLUMN_ALIASES[field].includes(key)) || null;
}

export function emptyRow(values = {}) {
  const row = {};
  for (const field of ROW_FIELDS) row[field] = text(values[field]);
  return row;
}

/**
 * Rows from a sheet given as an array of cell arrays. The heading row is the
 * first one with a name column; returns null when there is none.
 */
export function rowsFromTable(table) {
  const lines = Array.isArray(table) ? table : [];
  const headerIndex = lines.findIndex((cells) => (cells || []).some((cell) => fieldForHeader(cell) === "name"));
  if (headerIndex === -1) return null;

  const fields = lines[headerIndex].map(fieldForHeader);

  return lines
    .slice(headerIndex + 1)
    .filter((cells) => (cells || []).some((cell) => text(cell) !== ""))
    .map((cells) => {
      const values = {};
      fields.forEach((field, index) => {
        if (field && !text(values[field])) values[field] = cells[index];
      });
      return emptyRow(values);
    });
}

/** "₹1,200/-" → 1200. Empty → null. Anything that is not a price → NaN. */
export function parseAmount(value) {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? value : NaN;

  const cleaned = text(value)
    .replace(/^(₹|rs\.?|inr|\$)\s*/i, "")
    .replace(/\s*(\/-|\/=)$/, "")
    .replace(/,/g, "");

  if (!cleaned) return null;

  return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : NaN;
}

/**
 * Why a row cannot be imported, or an empty list. A new product needs a name,
 * category and price; an update changes only the fields that are filled.
 */
export function rowErrors(row, action = "create") {
  if (action === "skip") return [];

  const errors = [];
  const price = parseAmount(row.price);
  const discount = parseAmount(row.discountPrice);
  const stock = parseAmount(row.stockQty);

  if (!text(row.name)) errors.push("Name is required");
  if (action === "create" && !text(row.category)) errors.push("Category is required");
  if (Number.isNaN(price)) errors.push("Price is not a number");
  else if (action === "create" && price === null) errors.push("Price is required");
  if (Number.isNaN(discount)) errors.push("Discount price is not a number");
  else if (discount !== null && typeof price === "number" && discount > price) {
    errors.push("Discount price is above the price");
  }
  if (Number.isNaN(stock) || (stock !== null && !Number.isInteger(stock))) {
    errors.push("Stock must be a whole number");
  }

  return errors;
}
