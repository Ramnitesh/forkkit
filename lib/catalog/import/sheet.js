/*
 * Spreadsheet reading and the template download for the product import. Loaded
 * on demand, so the spreadsheet library is only downloaded when it is used.
 */
import * as XLSX from "xlsx";
import { rowsFromTable } from "./rows.mjs";

export async function readSheetRows(file) {
  const workbook = /\.csv$/i.test(file.name)
    ? XLSX.read(await file.text(), { type: "string", raw: true })
    : XLSX.read(await file.arrayBuffer(), { type: "array" });

  const name = workbook.SheetNames.find((sheet) => /product|item|menu/i.test(sheet)) || workbook.SheetNames[0];
  const table = XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, defval: "", raw: true });
  const rows = rowsFromTable(table);

  if (!rows) throw new Error(`${file.name}: no "name" column found. Use the template headings.`);

  return rows;
}

export function downloadTemplate({ withBarcode = false } = {}) {
  const header = ["category", "name", "description", "price", "discountPrice", "diet", "stockQty", "sku"];
  const sample = ["Cakes", "Chocolate Truffle", "500 g", 550, 499, "veg", "", "CAKE-CHOC-500"];

  if (withBarcode) {
    header.push("barcode");
    sample.push("");
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([header, sample]), "Products");
  XLSX.writeFile(workbook, "product-import-template.xlsx");
}
