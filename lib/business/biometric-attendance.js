/*
 * Pure helpers for fingerprint-device attendance (ZKTeco / eSSL "ADMS" push).
 * No database or request access here, so the rules are easy to test.
 *
 * The device sends ATTLOG lines such as
 *   12\t2026-12-22 09:03:41\t0\t1\t0\t0
 * (PIN, device local time, status, verify mode, ...). Device clocks are
 * treated as India time, the same as every other attendance time.
 */

export const MAX_PUNCHES_PER_REQUEST = 1000;

/** Punches closer than this to the last recorded time are double taps. */
export const DUPLICATE_WINDOW_MINUTES = 2;

const STAMP_RE = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}):\d{2}$/;

/** Largest slice of an uploaded export handled in one request. */
export const MAX_IMPORT_PUNCHES = 3000;

/** Parse an ATTLOG POST body into punches, skipping malformed lines. */
export function parseAttLog(body, limit = MAX_PUNCHES_PER_REQUEST) {
  const punches = [];

  for (const line of String(body || "").split(/\r?\n/)) {
    if (punches.length >= limit) break;

    const fields = line.split("\t");
    const pin = (fields[0] || "").trim();
    const match = STAMP_RE.exec((fields[1] || "").trim());

    if (!pin || pin.length > 32 || !match) continue;

    punches.push({
      pin,
      date: match[1],
      time: match[2],
      punchedAt: fields[1].trim(),
      raw: line.trim().slice(0, 200),
    });
  }

  return punches.sort((a, b) => a.punchedAt.localeCompare(b.punchedAt));
}

const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/**
 * Fold one punch (HH:MM) into the day's record: the first punch is the
 * check-in, later ones move the check-out. Returns the new record and whether
 * it changed.
 */
export function applyPunch(record, time) {
  const checkIn = record?.checkIn || null;
  const checkOut = record?.checkOut || null;

  if (!checkIn) return { checkIn: time, checkOut, changed: true };

  const last = checkOut || checkIn;

  if (Math.abs(minutes(time) - minutes(last)) < DUPLICATE_WINDOW_MINUTES) {
    return { checkIn, checkOut, changed: false };
  }

  if (minutes(time) < minutes(checkIn)) {
    return { checkIn: time, checkOut, changed: true };
  }

  if (!checkOut || minutes(time) > minutes(checkOut)) {
    return { checkIn, checkOut: time, changed: true };
  }

  return { checkIn, checkOut, changed: false };
}
