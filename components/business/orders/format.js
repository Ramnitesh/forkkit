export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export const DEFAULT_DURATION_MINUTES = 30;

// ============================================================
// DATE HELPERS
// ============================================================
export const pad = (n) => String(n).padStart(2, "0");

export const fromLocalValue = (value) => {
  if (!value) return "";

  const d = new Date(value);

  if (Number.isNaN(d.getTime())) {
    return "";
  }

  return d.toISOString();
};

export const getDateKey = (date) => {
  const d = new Date(date);

  if (Number.isNaN(d.getTime())) {
    return "";
  }

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const getDaysInMonth = (date) => {
  const d = new Date(date);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
};

export const getFirstDayOfMonth = (date) => {
  const d = new Date(date);

  // Monday = 0
  return (d.getDay() + 6) % 7;
};

export const addMinutes = (date, minutes) => {
  return new Date(new Date(date).getTime() + minutes * 60 * 1000);
};

export const formatTime = (date) => {
  if (!date) return "";

  const d = new Date(date);

  if (Number.isNaN(d.getTime())) {
    return "";
  }

  return d.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });
};

export const formatDayName = (date) => {
  return new Date(date).toLocaleDateString("en-IN", {
    weekday: "long",
  });
};

export const formatCalendarDate = (date) => {
  return new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

export const formatMonthYear = (date) => {
  return new Date(date).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
};

export const sameDay = (a, b) => {
  if (!a || !b) return false;

  return getDateKey(a) === getDateKey(b);
};

// ============================================================
// COMPACT ROW DISPLAY
// ============================================================

/*
 * Presentation-only formatting for the dense list rows.
 *
 * `formatDateTime` is deliberately verbose ("Mon, 12 Oct 2026, 02:30 PM"),
 * which is right for prose and far too wide for a 104px column. These two
 * helpers split the same value into a bold time and a short date so a row
 * can show the schedule without a second line of helper text.
 *
 * They read stored fields and never recompute anything.
 */

/** "02:30 PM" */
export const formatRowTime = (date) => formatTime(date);

/** "12 Oct 26" */
export const formatRowDate = (date) => {
  if (!date) return "";

  const d = new Date(date);

  if (Number.isNaN(d.getTime())) {
    return "";
  }

  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
  });
};
