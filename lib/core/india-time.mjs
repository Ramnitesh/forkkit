/*
 * Today's date and the clock time in India, whatever time zone the server or
 * the browser is set to. India is UTC+5:30 all year (no daylight saving).
 */
const OFFSET_MS = 330 * 60 * 1000;

const shifted = (now) => new Date(now.getTime() + OFFSET_MS).toISOString();

/** YYYY-MM-DD */
export function indiaDate(now = new Date()) {
  return shifted(now).slice(0, 10);
}

/** HH:MM, 24-hour */
export function indiaTime(now = new Date()) {
  return shifted(now).slice(11, 16);
}
