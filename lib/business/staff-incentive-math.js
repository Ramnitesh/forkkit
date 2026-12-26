/*
 * The arithmetic behind the monthly target incentive, free of database access
 * so it can run under plain Node in tests. See staff-incentive.js for how it is used.
 *
 * A team member earns the bonus of the highest slab their month's sales reach.
 * "Sales" is the same base commission uses (see staff-commission-math.js),
 * limited to the products and categories the owner chose, if any.
 */
import { lineProductId } from "../growth/membership-scope.js";
import { pointsValueOf } from "../payments/points-value.js";
import { money } from "./staff-commission-math.js";

/** The note on a ledger row for this month's incentive, so it is told apart from commission. */
export const INCENTIVE_NOTE_PREFIX = "incentive:";

export const incentiveNote = (month) => `${INCENTIVE_NOTE_PREFIX}${month}`;

/** YYYY-MM of an India date (YYYY-MM-DD) or timestamp, whichever it is given. */
export const monthOfDate = (value) => String(value || "").slice(0, 7);

/** The month before `month` (YYYY-MM). */
export function previousMonth(month) {
  const [year, number] = String(month).split("-").map(Number);
  const date = new Date(Date.UTC(year, number - 2, 1));

  return date.toISOString().slice(0, 7);
}

/** Where a month starts and ends as UTC timestamps: midnight India time on the 1st, up to the next 1st. */
export function monthBounds(month) {
  const [year, number] = String(month).split("-").map(Number);
  const next = new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 7);

  return {
    start: new Date(`${month}-01T00:00:00+05:30`).toISOString(),
    end: new Date(`${next}-01T00:00:00+05:30`).toISOString(),
  };
}

/**
 * Which order lines count. With no products or categories chosen every line counts;
 * otherwise a line counts when its product is chosen or sits in a chosen category.
 * `categoryOf` maps a product id to its category id.
 */
export function lineCounts(rule, categoryOf = new Map()) {
  const products = new Set(rule?.productIds || []);
  const categories = new Set(rule?.categoryIds || []);

  if (!products.size && !categories.size) return null;

  return (line) => {
    const id = lineProductId(line);

    return products.has(id) || categories.has(String(categoryOf.get(id) || ""));
  };
}

/** The bonus of the highest slab `sales` reaches, 0 when none. */
export function bonusFor(slabs, sales) {
  const reached = (slabs || []).filter((slab) => sales + 0.001 >= slab.target);

  return reached.length ? reached[reached.length - 1].bonus : 0;
}

/** Where `sales` stands: the slab reached (or null) and the next one to aim for (or null). */
export function progressFor(slabs, sales) {
  const list = [...(slabs || [])].sort((a, b) => a.target - b.target);
  const reached = list.filter((slab) => sales + 0.001 >= slab.target);

  return {
    sales: money(sales),
    reached: reached.length ? reached[reached.length - 1] : null,
    next: list.find((slab) => sales + 0.001 < slab.target) || null,
  };
}

/**
 * Splits a month's bonus across the orders that made up the sales, each taking the share its sales
 * had, so every bonus row points at the order it came from. `parts` is [{ orderId, base }]; the
 * shares add up to exactly `bonus` (the last order takes the rounding). Returns Map(orderId -> amount).
 */
export function splitBonus(bonus, parts) {
  const counted = (parts || []).filter((part) => part.base > 0);
  const total = counted.reduce((sum, part) => sum + part.base, 0);
  const shares = new Map();

  if (!(bonus > 0) || !(total > 0)) return shares;

  let given = 0;

  counted.forEach((part, index) => {
    const share = index === counted.length - 1 ? money(bonus - given) : money((bonus * part.base) / total);

    given = money(given + share);
    shares.set(part.orderId, share);
  });

  return shares;
}

/* ---------- Periods: a target can run for a day, a week, a month, a quarter or a year ---------- */

export const PERIODS = ["daily", "weekly", "monthly", "quarterly", "yearly"];

/*
 * A period is named by a key that says which kind it is, so a ledger note can be read on its own:
 *   daily "2026-12-26" · weekly "W2026-12-21" (its Monday) · monthly "2026-12" · quarterly "2026-Q4" · yearly "2026"
 * Dates are India dates (YYYY-MM-DD).
 */
const pad = (value) => String(value).padStart(2, "0");
const utcDate = (text) => new Date(`${text}T00:00:00Z`);
const dateText = (date) => date.toISOString().slice(0, 10);

/** `text` (YYYY-MM-DD) moved by `days`. */
export function addDays(text, days) {
  const date = utcDate(text);

  date.setUTCDate(date.getUTCDate() + days);

  return dateText(date);
}

/** The key of the period of kind `period` that contains the India date `text`. */
export function periodKey(period, text) {
  const day = String(text || "").slice(0, 10);
  const [year, month] = day.split("-").map(Number);

  if (period === "daily") return day;
  if (period === "weekly") return `W${addDays(day, -((utcDate(day).getUTCDay() + 6) % 7))}`;
  if (period === "quarterly") return `${year}-Q${Math.floor((month - 1) / 3) + 1}`;
  if (period === "yearly") return String(year);

  return `${year}-${pad(month)}`;
}

/** Which kind of period a key names. */
export function periodOfKey(key) {
  const text = String(key || "");

  if (text.startsWith("W")) return "weekly";
  if (/^\d{4}-Q\d$/.test(text)) return "quarterly";
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return "daily";
  if (/^\d{4}-\d{2}$/.test(text)) return "monthly";

  return "yearly";
}

/** The first India date of a period and the first date after it. */
export function periodDates(key) {
  const text = String(key);
  const period = periodOfKey(text);

  if (period === "daily") return { from: text, to: addDays(text, 1) };
  if (period === "weekly") return { from: text.slice(1), to: addDays(text.slice(1), 7) };
  if (period === "monthly") return { from: `${text}-01`, to: dateText(new Date(Date.UTC(Number(text.slice(0, 4)), Number(text.slice(5, 7)), 1))) };
  if (period === "quarterly") {
    const [year, quarter] = text.split("-Q").map(Number);

    return { from: `${year}-${pad((quarter - 1) * 3 + 1)}-01`, to: dateText(new Date(Date.UTC(year, quarter * 3, 1))) };
  }

  return { from: `${text}-01-01`, to: `${Number(text) + 1}-01-01` };
}

/** Where a period starts and ends as UTC timestamps: midnight India time. */
export function periodBounds(key) {
  const { from, to } = periodDates(key);

  return { start: new Date(`${from}T00:00:00+05:30`).toISOString(), end: new Date(`${to}T00:00:00+05:30`).toISOString() };
}

/** The key of the period just before `key`. */
export const previousKey = (key) => periodKey(periodOfKey(key), addDays(periodDates(key).from, -1));

const shortDate = (text, withYear = true) =>
  utcDate(text).toLocaleString("en-IN", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });

/** A period as people read it: "26 Dec 2026", "21–27 Dec 2026", "Dec 2026", "Q4 2026", "2026". */
export function periodLabel(key) {
  const text = String(key);
  const period = periodOfKey(text);
  const { from, to } = periodDates(text);

  if (period === "daily") return shortDate(text);
  if (period === "weekly") return `${shortDate(from, false)} – ${shortDate(addDays(to, -1))}`;
  if (period === "monthly") return utcDate(from).toLocaleString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
  if (period === "quarterly") return `${text.slice(5)} ${text.slice(0, 4)}`;

  return text;
}

/** The word for "this ___" in the progress card. */
export const PERIOD_NOUN = { daily: "today", weekly: "this week", monthly: "this month", quarterly: "this quarter", yearly: "this year" };

/* ---------- Per-item incentive: an amount or a percent on each sale of a chosen product, no target ---------- */

/** The note on a per-item incentive row; target bonuses carry their period key instead. */
export const ITEM_INCENTIVE_NOTE = `${INCENTIVE_NOTE_PREFIX}item`;

/**
 * What a member earns on one bill from the per-item rules.
 * `items` is [{ kind: "product" | "category", id, type: "fixed" | "percent", value }]: "fixed" pays `value` rupees
 * for each unit sold, "percent" pays that percent of the line after discounts and before tax. A product's own rule
 * wins over its category's. Like commission, it follows how much of the bill is paid. Staff earn on their own lines
 * (an untagged line belongs to the assigned staff); a manager earns on every line of the outlet.
 */
export function itemIncentiveTarget(order, { items = [], memberId, role, paidFraction, categoryOf = new Map() }) {
  const status = String(order?.status || "").toLowerCase();
  const paymentStatus = String(order?.paymentStatus || "").toLowerCase();

  if (!order || !items.length || status === "cancelled" || paymentStatus === "refunded") return 0;

  const byProduct = new Map(items.filter((rule) => rule.kind === "product").map((rule) => [rule.id, rule]));
  const byCategory = new Map(items.filter((rule) => rule.kind === "category").map((rule) => [rule.id, rule]));
  const lines = (Array.isArray(order.items) ? order.items : []).filter((line) => !(line?._resource || line?.resourceId));
  const qtyOf = (line) => Math.max(1, Math.floor(Number(line.qty) || 1));
  const grossOf = (line) => Math.max(0, Number(line.unitPrice || line.price || 0)) * qtyOf(line);
  const itemsTotal = lines.reduce((sum, line) => sum + grossOf(line), 0);

  if (itemsTotal <= 0) return 0;

  const discounts = Number(order.manualDiscount || 0) + Number(order.membershipDiscount || 0) + pointsValueOf(order);
  const netFactor = Math.max(0, (itemsTotal - discounts) / itemsTotal);
  const share = Math.min(1, Math.max(0, Number(paidFraction) || 0));
  let total = 0;

  for (const line of lines) {
    if (role !== "manager" && String(line.staffId || order.assignedStaffId || "").trim() !== memberId) continue;

    const id = lineProductId(line);
    const rule = byProduct.get(id) || byCategory.get(String(categoryOf.get(id) || ""));

    if (!rule) continue;

    total += rule.type === "percent" ? (grossOf(line) * netFactor * rule.value) / 100 : rule.value * qtyOf(line);
  }

  return money(total * share);
}
