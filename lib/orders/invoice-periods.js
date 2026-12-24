/*
 * Ready-made date ranges for the Invoices filter, as YYYY-MM-DD days in India
 * time, so one "Period" choice replaces a pair of date boxes.
 */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const PERIOD_OPTIONS = [
  ["", "All time"],
  ["today", "Today"],
  ["week", "Last 7 days"],
  ["month", "This month"],
  ["lastMonth", "Last month"],
  ["year", "This financial year"],
];

const day = (ms) => new Date(ms).toISOString().slice(0, 10);

/** { from, to } for a period key (both "" for all time), relative to `now`. */
export function periodRange(period, now = Date.now()) {
  const local = now + IST_OFFSET_MS;
  const today = new Date(local);
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();

  switch (period) {
    case "today":
      return { from: day(local), to: day(local) };
    case "week":
      return { from: day(local - 6 * DAY_MS), to: day(local) };
    case "month":
      return { from: day(Date.UTC(year, month, 1)), to: day(local) };
    case "lastMonth":
      return { from: day(Date.UTC(year, month - 1, 1)), to: day(Date.UTC(year, month, 1) - DAY_MS) };
    case "year":
      /* The financial year runs April to March. */
      return { from: day(Date.UTC(month >= 3 ? year : year - 1, 3, 1)), to: day(local) };
    default:
      return { from: "", to: "" };
  }
}
