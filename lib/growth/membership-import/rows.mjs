/*
 * One row of a bulk membership import (individual members of one plan), shared by
 * the upload screen and the server.
 */
import { normalizePhone } from "../../core/phone.js";
import { headingRole, joinName } from "../../business/customer-import/rows.mjs";
import { dateFrom, dateOrder, detectColumns, fieldForHeading, percentFrom } from "./columns.mjs";

export const MAX_IMPORT_ROWS = 500;

export const ROW_FIELDS = ["planId", "plan", "name", "phone", "amountPaid"];

/* Read from the file only to prefill a new plan; never sent with a row. */
const FILE_FIELDS = ["plan", "name", "phone", "amountPaid", "discountPercent", "date"];

const text = (value) => String(value ?? "").trim();

export function emptyRow(values = {}) {
  const row = {};
  for (const field of FILE_FIELDS) row[field] = text(values[field]);
  return row;
}

/**
 * Rows from cell arrays. The heading row is the first with a phone column; null when none.
 * The array also carries `columns`: which heading was taken for which field, for the review.
 * Amounts and % found in several columns of a row are all kept (the owner picks one); a %
 * written inside the plan text ("Gold 10%") is picked out.
 */
export function rowsFromTable(table) {
  const lines = Array.isArray(table) ? table : [];
  const headerIndex = lines.findIndex((cells) => (cells || []).some((cell) => fieldForHeading(cell) === "phone"));
  if (headerIndex === -1) return null;

  const body = lines
    .slice(headerIndex + 1)
    .filter((cells) => (cells || []).some((cell) => text(cell) !== ""));
  const { fields, found } = detectColumns(lines[headerIndex], body);

  /* Day first or month first, settled per date column from all its values. */
  const orders = fields.map((field, index) => (field === "date" ? dateOrder(body.map((cells) => (cells || [])[index])) : "dmy"));

  const rows = body.map((cells) => {
    const values = { amountPaid: [], discountPercent: [], date: [] };
    const pieces = { first: "", middle: "", last: "", full: "" };
    let strayPercent = "";

    fields.forEach((field, index) => {
      const cell = text((cells || [])[index]);
      if (!field || cell === "") return;

      if (field === "amountPaid") values.amountPaid.push(cell);
      else if (field === "date") values.date.push(dateFrom(cell, orders[index]) || cell);
      else if (field === "discountPercent") values.discountPercent.push(percentFrom(cell, true) || cell);
      else if (field === "name") pieces[headingRole(lines[headerIndex][index])?.part || "full"] ||= cell;
      else if (!values[field]) values[field] = cell;
    });

    /* Cells that no heading explained, such as "Gold 10%", can still say what the discount is. */
    (cells || []).forEach((cell, index) => {
      if (!strayPercent && (!fields[index] || fields[index] === "plan")) strayPercent = percentFrom(cell);
    });

    const parts = [pieces.first, pieces.middle, pieces.last];

    return emptyRow({
      ...values,
      name: parts.some(Boolean) ? joinName(parts) : joinName([pieces.full]),
      amountPaid: values.amountPaid.join("; "),
      date: values.date.join("; "),
      discountPercent: values.discountPercent.length ? values.discountPercent.join("; ") : strayPercent,
    });
  });

  rows.columns = found;
  return rows;
}

export const rowPhone = (row) => normalizePhone(row.phone);

/** Plans are matched by name, ignoring case and extra spaces. */
export const planKey = (name) => text(name).toLowerCase().replace(/\s+/g, " ");

/**
 * A cell that lists several values: "500, 1000", "500 / 1000", "500; 1000" or one per line.
 * A comma between groups of three digits ("1,200") is a thousands separator, not a split.
 */
export function splitList(value) {
  return text(value)
    .split(/[;/|\n]|,\s+|\s+(?:and|or|&)\s+/i)
    .flatMap((part) => (/^[^\d]*\d{1,3}(,\d{3})+(\.\d+)?$/.test(part.trim()) ? [part] : part.split(",")))
    .map((part) => part.trim())
    .filter(Boolean);
}

/* The lines one row stands for: one per amount in its cell, each with its own % when the cell lists them too. */
function linesOf(row) {
  const amounts = splitList(row.amountPaid);
  const percents = splitList(row.discountPercent);
  const dates = splitList(row.date);
  const count = Math.max(amounts.length, percents.length, dates.length, 1);

  return Array.from({ length: count }, (_, index) => ({
    plan: text(row.plan),
    amountPaid: amounts.length > 1 || amounts.length === count ? amounts[index] || "" : amounts[0] || "",
    discountPercent: percents.length === 1 ? percents[0] : percents[index] || "",
    date: dates.length === 1 ? dates[0] : dates[index] || "",
  }));
}

/**
 * One entry per customer. A phone listed several times, on different rows or with several
 * amounts in one cell, keeps every distinct line (plan, discount % and amount; a blank amount
 * means full price) as an option, so the owner can choose which one to enroll. The first
 * line is selected.
 */
export function groupRows(rows) {
  const groups = new Map();

  for (const row of rows) {
    const id = rowPhone(row) || text(row.phone);
    const group = groups.get(id) || { phone: text(row.phone), name: "", options: [], selected: 0 };

    if (!group.name) group.name = text(row.name);

    for (const option of linesOf(row)) {
      if (!group.options.some((item) => item.plan.toLowerCase() === option.plan.toLowerCase() && item.discountPercent === option.discountPercent && item.amountPaid === option.amountPaid && item.date === option.date)) {
        group.options.push(option);
      }
    }
    groups.set(id, group);
  }

  /* Newest first, so the latest payment is the one selected; lines without a date keep their order after the dated ones. */
  return [...groups.values()].map((group) => ({
    ...group,
    options: group.options
      .map((option, index) => ({ option, index }))
      .sort((a, b) => (b.option.date || "").localeCompare(a.option.date || "") || a.index - b.index)
      .map(({ option }) => option),
  }));
}

/**
 * The existing plan a file line points at: the one with its name, else the first with its
 * discount %, else the default plan (the plan the import was opened from). Null when none fits.
 */
export function matchPlan(option, plans, defaultPlan = null) {
  const name = planKey(option.plan);
  const percent = text(option.discountPercent);

  if (name) {
    const byName = plans.find((plan) => planKey(plan.name) === name);
    if (byName) return byName;
  }

  if (percent !== "" && Number.isFinite(Number(percent))) {
    const byPercent = plans.find((plan) => Number(plan.discountPercent) === Number(percent));
    if (byPercent) return byPercent;
  }

  return !name && percent === "" ? defaultPlan : null;
}

/** "10" → "10% off"; the label that goes next to a plan name. */
export const percentLabel = (value) => `${Number(value) || 0}% off`;

/** A new plan's price, validity and discount, as typed; the problems with them, if any. */
export function planSpecErrors(spec) {
  const errors = [];
  const price = Number(text(spec.price) || 0);
  const days = Number(text(spec.durationDays) || 0);
  const discount = Number(text(spec.discountPercent) || 0);

  if (!Number.isFinite(price) || price < 0) errors.push("Price must be a number");
  if (!Number.isInteger(days) || days < 0) errors.push("Validity must be whole days");
  if (!Number.isFinite(discount) || discount < 0 || discount > 100) errors.push("Discount must be 0 to 100");

  return errors;
}

/** Amount paid in rupees: blank = paid in full (null), otherwise a number, or NaN. */
export function parseAmountPaid(value) {
  const cleaned = text(value).replace(/^(₹|rs\.?|inr)\s*/i, "").replace(/,/g, "");
  if (!cleaned) return null;
  return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : NaN;
}

export function rowErrors(row) {
  const errors = [];

  if (!text(row.plan) && !text(row.planId)) errors.push("Plan is required");
  if (!text(row.phone)) errors.push("Phone is required");
  else if (!rowPhone(row)) errors.push("Phone number is not valid");
  if (Number.isNaN(parseAmountPaid(row.amountPaid))) errors.push("Amount paid is not a number");

  return errors;
}
