/*
 * One row of a bulk customer import, shared by the upload screen and the server:
 * reading spreadsheet columns, and saying what is wrong with a row.
 */
import { normalizePhone } from "../../core/phone.js";

export const MAX_IMPORT_ROWS = 1000;

export const ROW_FIELDS = ["name", "phone", "email"];

/* Headings a spreadsheet may use for each field, compared without spaces or case. */
const COLUMN_ALIASES = {
  name: ["name", "customer", "customername", "fullname"],
  phone: ["phone", "phoneno", "phonenumber", "mobile", "mobileno", "mobilenumber", "contact", "contactno", "whatsapp"],
  email: ["email", "emailid", "emailaddress", "mail"],
};

const text = (value) => String(value ?? "").trim();

const headerKey = (value) => text(value).toLowerCase().replace(/[^a-z]/g, "");

function fieldForHeader(value) {
  const key = headerKey(value);
  return Object.keys(COLUMN_ALIASES).find((field) => COLUMN_ALIASES[field].includes(key)) || null;
}

export function emptyRow(values = {}) {
  const row = {};
  for (const field of ROW_FIELDS) row[field] = text(values[field]);
  return row;
}

/**
 * Rows from a sheet given as an array of cell arrays. The heading row is the
 * first one with a phone column; returns null when there is none.
 */
export function rowsFromTable(table) {
  const lines = Array.isArray(table) ? table : [];
  const headerIndex = lines.findIndex((cells) => (cells || []).some((cell) => fieldForHeader(cell) === "phone"));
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

/** The canonical form of a row's phone, or "" when it is not a valid number. */
export const rowPhone = (row) => normalizePhone(row.phone);

/** Why a row cannot be imported, or an empty list. */
export function rowErrors(row) {
  const errors = [];

  if (!text(row.name)) errors.push("Name is required");
  if (!text(row.phone)) errors.push("Phone is required");
  else if (!rowPhone(row)) errors.push("Phone number is not valid");
  if (text(row.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(row.email))) errors.push("Email is not valid");

  return errors;
}
