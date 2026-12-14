/*
 * The date window the analytics reports read.
 */


function isoDaysAgo(days) {
  const date = new Date();

  date.setDate(date.getDate() - days);

  return date.toISOString();
}

function lastNDays(days, isoFormat = true) {
  const out = [];

  const now = new Date();

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = new Date(now);

    day.setDate(day.getDate() - offset);

    out.push(isoFormat ? day.toISOString().slice(0, 10) : day);
  }

  return out;
}

export function parseDateRange({ from, to, days = 14 } = {}) {
  const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));
  const today = new Date().toISOString().slice(0, 10);
  const endDate = validDate(to) ? to : today;
  let startDate = validDate(from) ? from : null;

  if (!startDate) {
    const fallbackDays = Math.min(366, Math.max(1, Number(days) || 14));
    const start = new Date(`${endDate}T00:00:00.000Z`);
    start.setUTCDate(start.getUTCDate() - fallbackDays + 1);
    startDate = start.toISOString().slice(0, 10);
  }

  if (startDate > endDate) {
    throw new Error("Start date must be on or before end date.");
  }

  const rangeLength =
    Math.floor(
      (Date.parse(`${endDate}T00:00:00.000Z`) -
        Date.parse(`${startDate}T00:00:00.000Z`)) /
        86400000,
    ) + 1;
  if (rangeLength > 366) {
    throw new Error("Date ranges are limited to 366 days.");
  }

  const endExclusive = new Date(`${endDate}T00:00:00.000Z`);
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

  return {
    fromDate: startDate,
    toDate: endDate,
    from: `${startDate}T00:00:00.000Z`,
    to: endExclusive.toISOString(),
  };
}

export function datesInRange(fromDate, toDate) {
  const dates = [];
  const cursor = new Date(`${fromDate}T00:00:00.000Z`);
  const end = new Date(`${toDate}T00:00:00.000Z`);

  while (cursor <= end && dates.length < 366) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dates;
}
