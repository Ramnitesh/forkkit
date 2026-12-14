/*
 * The clock stores work on. Booking times are saved either with a zone or as a
 * plain "2026-12-20T19:00:00" typed on the store's clock. Reading a plain one
 * with `new Date()` uses the server's zone, which shifts it by hours on a server
 * running in UTC. Read booking times through here instead.
 *
 * Every store is in India, which has no daylight saving, so one fixed offset is
 * enough. STORE_UTC_OFFSET changes it.
 */

const INDIA = "+05:30";

const PLAIN = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{1,2}):(\d{2})(:\d{2}(?:\.\d+)?)?)?$/;

export function storeOffset() {
  const value = String(process.env.STORE_UTC_OFFSET || "").trim();

  return /^[+-](0\d|1[0-4]):[0-5]\d$/.test(value) ? value : INDIA;
}

function offsetMinutes() {
  const offset = storeOffset();
  const minutes = Number(offset.slice(1, 3)) * 60 + Number(offset.slice(4));

  return offset.startsWith("-") ? -minutes : minutes;
}

/** Milliseconds since the epoch for a saved time, or NaN. */
export function storeInstant(value) {
  const text = String(value ?? "").trim();
  const plain = text.match(PLAIN);

  if (!plain) return Date.parse(text);

  const [, date, hours = "0", minutes = "00", seconds = ":00"] = plain;

  return Date.parse(`${date}T${hours.padStart(2, "0")}:${minutes}${seconds}${storeOffset()}`);
}

/** The store's date, time of day and weekday at an instant. */
export function storeClock(instant) {
  const shifted = new Date(new Date(instant).getTime() + offsetMinutes() * 60_000);

  return {
    date: shifted.toISOString().slice(0, 10),
    minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
    dayOfWeek: shifted.getUTCDay(),
  };
}

/**
 * "Now" for opening hours: a Date whose getHours(), getDay() and so on show the
 * store's clock. Server and browser then agree on whether a store is open. Use
 * it only to read those parts, not to compare instants.
 */
export function storeNow(instant = Date.now()) {
  const { date, minutes } = storeClock(instant);
  const [year, month, day] = date.split("-").map(Number);

  return new Date(year, month - 1, day, Math.floor(minutes / 60), minutes % 60);
}
