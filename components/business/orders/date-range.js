import { getDateKey, formatCalendarDate } from "./format";

// ============================================================
// DATE RANGE FILTER
// ============================================================

/*
 * The orders list filters server-side on a half-open instant range
 * (`>= from` AND `< to`) against the record's fulfillment moment -
 * COALESCE("scheduledAt","createdAt"), parsed as a timestamp rather than
 * compared as text.
 *
 * "Today" has to mean today *where the business owner is sitting*, so the
 * browser's local calendar day is converted to UTC instants before being
 * put in the URL. Sending a bare `YYYY-MM-DD` would slice on the UTC date
 * and quietly drop or duplicate orders around midnight.
 *
 * The list also sends this browser's UTC offset as `tz`. `scheduledAt` is a
 * text column holding a mix of shapes, some of them offset-free
 * (`2026-10-04T20:00`), and a server reading those has to be told which
 * clock they were typed on - see lib/orders/order-window.js. Without it the server
 * falls back to the database's own zone, which is right on this deployment
 * and quietly wrong for anyone whose browser is set elsewhere.
 */
export const startOfDayUtc = (date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);

/** UTC ISO instant for the start of the given local day. */
export const dayStartIso = (date) => startOfDayUtc(date).toISOString();

/** UTC ISO instant for the start of the day *after* the given local day. */
export const dayAfterEndIso = (date) =>
  new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + 1,
    0,
    0,
    0,
    0,
  ).toISOString();

export const addDays = (date, days) => {
  const d = new Date(date);

  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
};

/**
 * Preset date windows, resolved against the browser's local calendar.
 * Each returns the UTC ISO pair the API expects, or nulls for "all time".
 */
export const DATE_PRESETS = [
  {
    key: "today",
    label: "Today",
    resolve: () => {
      const now = new Date();

      return { from: dayStartIso(now), to: dayAfterEndIso(now) };
    },
  },
  {
    key: "yesterday",
    label: "Yesterday",
    resolve: () => {
      const day = addDays(new Date(), -1);

      return { from: dayStartIso(day), to: dayAfterEndIso(day) };
    },
  },
  {
    key: "last7",
    label: "Last 7 days",
    resolve: () => {
      const now = new Date();

      return {
        from: dayStartIso(addDays(now, -6)),
        to: dayAfterEndIso(now),
      };
    },
  },
  {
    key: "thisMonth",
    label: "This month",
    resolve: () => {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);

      return { from: dayStartIso(start), to: end.toISOString() };
    },
  },
  {
    key: "lastMonth",
    label: "Last month",
    resolve: () => {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 1);

      return { from: dayStartIso(start), to: end.toISOString() };
    },
  },
  {
    key: "all",
    label: "All time",
    resolve: () => ({ from: null, to: null }),
  },
];

/** Resolves a preset key to its { from, to } pair. */
export const resolveDatePreset = (key) => {
  const preset = DATE_PRESETS.find((p) => p.key === key);

  return preset ? preset.resolve() : null;
};

/** Matches a { from, to } pair back to a preset key, else "custom". */
export const matchDatePreset = (from, to) => {
  if (!from && !to) return "all";

  const found = DATE_PRESETS.find((preset) => {
    if (preset.key === "all") return false;

    const range = preset.resolve();

    return range.from === from && range.to === to;
  });

  return found ? found.key : "custom";
};

/** Human summary of the active window, for the range-picker trigger. */
export const describeDateRange = (from, to) => {
  if (!from && !to) return "All time";

  if (from && to) {
    const start = new Date(from);
    const end = new Date(to);

    // The exclusive end is midnight after the last day, so step back one.
    const lastDay = addDays(end, -1);

    if (getDateKey(start) === getDateKey(lastDay)) {
      return formatCalendarDate(start);
    }

    return `${start.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – ${lastDay.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;
  }

  const only = new Date(from || to);

  return Number.isNaN(only.getTime()) ? "All time" : formatCalendarDate(only);
};

/* "YYYY-MM-DD" (a date box) as that local day. */
export const parseDay = (value) => {
  const [year, month, day] = String(value || "").split("-").map(Number);

  return year && month && day ? new Date(year, month - 1, day) : null;
};

/** A custom range from two date boxes: the first day's start to the day after the last. */
export const customRange = (fromDay, toDay) => {
  const first = parseDay(fromDay);
  const last = parseDay(toDay);

  return first && last && first <= last ? { from: dayStartIso(first), to: dayAfterEndIso(last) } : null;
};

/** The two date boxes' values for a { from, to } window (the end is exclusive, so step back a day). */
export const rangeDays = (from, to) => ({
  from: from ? getDateKey(new Date(from)) : "",
  to: to ? getDateKey(addDays(new Date(to), -1)) : "",
});
