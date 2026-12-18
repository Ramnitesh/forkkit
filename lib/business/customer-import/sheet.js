/*
 * Spreadsheet reading and the template download for the customer import. Loaded
 * on demand, so the spreadsheet library is only downloaded when it is used.
 */
import * as XLSX from "xlsx";
import { rowsFromTable } from "./rows.mjs";

export const ACCEPTED_FILES = ".xlsx,.xls,.csv";
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function checkFile(file) {
  if (!/\.(xlsx|xls|csv)$/i.test(file.name)) return `${file.name}: choose an Excel or CSV file.`;
  if (file.size > MAX_FILE_BYTES) return `${file.name}: files must be 10 MB or smaller.`;
  return null;
}

export async function readSheetRows(file, parse = rowsFromTable, missing = "phone") {
  const workbook = /\.csv$/i.test(file.name)
    ? XLSX.read(await file.text(), { type: "string", raw: true })
    : XLSX.read(await file.arrayBuffer(), { type: "array" });

  const name = workbook.SheetNames.find((sheet) => /customer|contact/i.test(sheet)) || workbook.SheetNames[0];
  const table = XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, defval: "", raw: true });
  const rows = parse(table);

  if (!rows) throw new Error(`${file.name}: no "${missing}" column found. Use the template headings.`);

  return rows;
}

export function downloadTemplate() {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ["name", "phone", "email"],
    ["Asha Verma", "9876543210", "asha@example.com"],
  ]);
  XLSX.utils.book_append_sheet(workbook, sheet, "Customers");
  XLSX.writeFile(workbook, "customer-import-template.xlsx");
}
