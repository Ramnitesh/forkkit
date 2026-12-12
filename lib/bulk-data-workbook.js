/*
 * Excel reading and the template download for the platform bulk-data page.
 * The page imports this on demand, so the spreadsheet library is only
 * downloaded when someone actually uses it.
 */
import * as XLSX from "xlsx";

function normalizeText(value) {
  return String(value ?? "").trim();
}

function convertSheetToRows(sheet) {
  if (!sheet) {
    return [];
  }

  const rawRows = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: "",
    raw: false,
  });

  if (!rawRows || rawRows.length === 0) {
    return [];
  }

  const headers = rawRows[0].map((header) =>
    normalizeText(header).toLowerCase(),
  );
  const parsed = rawRows.slice(1).filter((row) => {
    if (!Array.isArray(row)) {
      return false;
    }

    return row.some((cell) => normalizeText(cell) !== "");
  });

  return parsed.map((row) => {
    const record = {};

    headers.forEach((header, index) => {
      record[header] = row[index] ?? "";
    });

    return record;
  });
}

function getFirstMatchingSheet(workbook, matcher) {
  const sheetNames = workbook?.SheetNames || [];

  for (const sheetName of sheetNames) {
    if (matcher.test(sheetName)) {
      return workbook.Sheets[sheetName];
    }
  }

  return workbook?.Sheets?.[sheetNames[0]] || null;
}

function buildTemplateWorkbook() {
  const categories = [
    ["name", "icon", "order"],
    ["Cakes", "🎂", 1],
    ["Pastries", "🥐", 2],
    ["Beverages", "☕", 3],
  ];

  const products = [
    [
      "category",
      "name",
      "description",
      "price",
      "discountPrice",
      "diet",
      "available",
      "badges",
    ],
    [
      "Cakes",
      "Chocolate Cake",
      "Rich chocolate cake",
      599,
      549,
      "veg",
      true,
      "Bestseller",
    ],
    [
      "Pastries",
      "Croissant",
      "Buttery layered pastry",
      220,
      190,
      "veg",
      true,
      "Popular",
    ],
  ];

  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet(categories),
    "Categories",
  );

  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet(products),
    "Products",
  );

  return workbook;
}

export function readBulkWorkbook(data) {
  const workbook = XLSX.read(data, { type: "array" });

  return {
    uploadedCategories: convertSheetToRows(getFirstMatchingSheet(workbook, /categories?/i)),
    uploadedProducts: convertSheetToRows(getFirstMatchingSheet(workbook, /products?/i)),
  };
}

export function downloadTemplateWorkbook() {
  XLSX.writeFile(buildTemplateWorkbook(), "bulk-data-template.xlsx");
}
