/*
 * One row of a bulk customer import, shared by the upload screen and the server:
 * reading spreadsheet columns, and saying what is wrong with a row.
 */
import { normalizePhone } from "../../core/phone.js";

export const MAX_IMPORT_ROWS = 1000;

export const ROW_FIELDS = ["name", "phone", "email"];

const text = (value) => String(value ?? "").trim();

/*
 * What a column heading means. Name can be one column ("Customer Name", "Full Name") or
 * pieces ("First Name", "Middle", "Last Name", "Surname"); the pieces are joined with spaces.
 * Anything with "name" in it that is not a piece counts as the full name.
 */
const PHONE = /^(?!.*\bname\b)(?=.*(?:phone|mobile|contact|whats?\s*app|\bcell\b|\btel\b|\bmob))/i;
const EMAIL = /e-?mail|\bmail\b/i;
const LAST = /surname|last|family|\blname\b|\bsur\b/i;
const MIDDLE = /middle|\bmname\b/i;
const FIRST = /first|given|forename|\bfname\b/i;
const FULL = /name|customer|client|guest|member|holder|person/i;

/** { field, part } for a heading: field is name, phone or email; part is first, middle, last or full for a name. */
export function headingRole(heading) {
  const words = text(heading);
  if (!words) return null;
  if (PHONE.test(words)) return { field: "phone" };
  if (EMAIL.test(words)) return { field: "email" };

  if (/name|first|last|middle|surname|given|forename|family|customer|client|guest|member|holder|person/i.test(words)) {
    if (LAST.test(words)) return { field: "name", part: "last" };
    if (MIDDLE.test(words)) return { field: "name", part: "middle" };
    if (FIRST.test(words)) return { field: "name", part: "first" };
    if (FULL.test(words)) return { field: "name", part: "full" };
  }

  return null;
}

const digitsOf = (value) => text(value).replace(/\D/g, "");
const phoneLike = (value) => digitsOf(value).length >= 10 && digitsOf(value).length <= 13 && /^[+\d\s().-]+$/.test(text(value));
const mostly = (cells, test) => {
  const filled = cells.filter((cell) => text(cell) !== "");
  return filled.length > 0 && filled.filter(test).length / filled.length >= 0.6;
};

export function emptyRow(values = {}) {
  const row = {};
  for (const field of ROW_FIELDS) row[field] = text(values[field]);
  return row;
}

/* "Asha", "", "Verma" → "Asha Verma"; a word already in the name is not repeated. */
export function joinName(pieces) {
  const words = [];

  for (const piece of pieces) {
    for (const word of text(piece).split(/\s+/).filter(Boolean)) {
      if (words[words.length - 1]?.toLowerCase() !== word.toLowerCase()) words.push(word);
    }
  }

  return words.join(" ");
}

/**
 * Rows from a sheet given as an array of cell arrays. The heading row is the first one with
 * a phone column; with no such heading, the phone column is found by its values instead.
 * Returns null when no phone column can be found. The array also carries `columns`: which
 * headings were used for each field, for the review screen.
 */
export function rowsFromTable(table) {
  const lines = (Array.isArray(table) ? table : []).filter((cells) => (cells || []).some((cell) => text(cell) !== ""));
  let headerIndex = lines.findIndex((cells) => cells.some((cell) => headingRole(cell)?.field === "phone"));
  let headings;

  if (headerIndex !== -1) headings = lines[headerIndex];
  else {
    /* No phone heading: the first line is the headings unless it already holds a phone number. */
    headerIndex = lines.length && !lines[0].some(phoneLike) ? 0 : -1;
    headings = headerIndex === 0 ? lines[0] : [];
  }

  const body = lines.slice(headerIndex + 1);
  const width = Math.max(headings.length, ...body.map((cells) => cells.length), 0);
  const roles = Array.from({ length: width }, (_, index) => headingRole(headings[index]));
  const guessed = new Set();

  if (!roles.some((role) => role?.field === "phone")) {
    const index = roles.findIndex((role, column) => !role && mostly(body.map((cells) => cells[column]), phoneLike));
    if (index === -1) return null;
    roles[index] = { field: "phone" };
    guessed.add("phone");
  }

  if (!roles.some((role) => role?.field === "email")) {
    const index = roles.findIndex((role, column) => !role && mostly(body.map((cells) => cells[column]), (cell) => /^[^\s@]+@[^\s@]+$/.test(text(cell))));
    if (index !== -1) {
      roles[index] = { field: "email" };
      guessed.add("email");
    }
  }

  if (!roles.some((role) => role?.field === "name")) {
    const index = roles.findIndex((role, column) => !role && mostly(body.map((cells) => cells[column]), (cell) => /[a-z]/i.test(text(cell)) && !/@/.test(text(cell))));
    if (index !== -1) {
      roles[index] = { field: "name", part: "full" };
      guessed.add("name");
    }
  }

  const rows = body.map((cells) => {
    const values = {};
    const pieces = { first: "", middle: "", last: "", full: "" };

    roles.forEach((role, index) => {
      const cell = text(cells[index]);
      if (!role || cell === "") return;
      if (role.field === "name") pieces[role.part] ||= cell;
      else values[role.field] ||= cell;
    });

    const parts = [pieces.first, pieces.middle, pieces.last];
    values.name = parts.some(Boolean) ? joinName(parts) : joinName([pieces.full]);

    return emptyRow(values);
  });

  const headingOf = (index) => text(headings[index]) || `Column ${index + 1}`;
  const used = (field, part) => roles.map((role, index) => (role?.field === field && (!part || role.part === part) ? headingOf(index) : null)).filter(Boolean);
  const nameFrom = ["first", "middle", "last"].flatMap((part) => used("name", part));

  rows.columns = [
    { label: "Name", from: nameFrom.length ? nameFrom : used("name", "full"), guessed: guessed.has("name") },
    { label: "Phone", from: used("phone"), guessed: guessed.has("phone") },
    { label: "Email", from: used("email"), guessed: guessed.has("email") },
  ].filter((column) => column.from.length);

  return rows;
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
