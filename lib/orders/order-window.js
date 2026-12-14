/**
 *  THE ORDER LIST DATE WINDOW
 *  ===========================
 *
 *  Filters the orders list by a half-open instant range on the record's
 *  fulfillment moment - `scheduledAt` when it has one, otherwise the moment
 *  the order was placed.
 *
 *
 *  WHY THIS IS NOT A STRING COMPARISON
 *  -----------------------------------
 *
 *  Both columns are `text`, and the list used to compare them as text against
 *  a `toISOString()` boundary. That is only correct when *both* sides carry a
 *  UTC offset, and they never did.
 *
 *  `scheduledAt` has been written by several paths over the life of this
 *  table, and all of their output is still sitting in it:
 *
 *    2026-10-04T20:00              naive local wall clock   (16 chars)
 *    2026-10-04T17:30:00           naive, with seconds      (19)
 *    2026-09-15T17:15:00+05:30     explicit offset          (25)
 *    2026-10-21T08:00:00.000Z      toISOString() output     (24)
 *
 *  `createdAt` is always the last of those.
 *
 *  A naive string read as text is not a wall clock, it is an offset-free UTC
 *  guess - and guessing wrong puts it in the wrong day. An 8pm booking stored
 *  as `2026-10-04T20:00` sorts *above* the end of its own day in IST, because
 *  that day ends at `2026-10-04T18:30:00.000Z`. So "Today" silently dropped
 *  every record booked after half past six, while the same record showed up
 *  the moment you widened the window or opened the calendar. Which is the
 *  confusing half: the data was there, the filter was lying about where it
 *  was, and nothing on the page could explain the difference.
 *
 *
 *  WHY PARSING FIXES IT, AND WHY IT FIXES THE WHOLE TABLE
 *  ---------------------------------------------------
 *
 *  A string with an offset is cast to `timestamptz` as it is; a naive one is
 *  read as a wall clock in the given zone. After that every row is a real
 *  instant, so the comparison is right regardless of which writer produced it -
 *  no backfill, no migration, and the four formats above can keep coexisting.
 *
 *  It also lands on the same answer the screen already gives the owner.
 *  `formatDateTime` renders in the browser's own zone, and a naive string
 *  parses as local time there - so reading naive strings in the viewer's zone
 *  is what makes the filter agree with the timestamp printed beside the row.
 *
 *
 *  THE ZONE
 *  -------
 *
 *  Naive timestamps carry no zone, so one has to be supplied to read them.
 *  The list sends the browser's own UTC offset, because the person who typed
 *  a bare `2026-10-04T20:00` into a `datetime-local` field meant their own
 *  clock, and the person filtering by "Today" is reading the same clock. When
 *  no offset is supplied - an older bookmark, a direct API call - they are read
 *  on the store's clock (lib/core/store-time.mjs).
 *
 *
 *  ONE COST, STATED PLAINLY
 *  ------------------------
 *
 *  The cast is not index-friendly. `orders_tenant_fulfillment_idx` is built on
 *  the raw `COALESCE("scheduledAt", "createdAt")` text expression, so it can
 *  no longer serve this predicate and the range scan falls back to the tenant
 *  index. That is a deliberate trade: a filter that hides a third of today's
 *  bookings is worse than a slower one. If this ever needs optimising the
 *  honest route is a generated column holding the parsed instant, indexed -
 *  not loosening the comparison again.
 */

import { storeOffset } from "../core/store-time.mjs";

/**
 * Rewrites a caller-supplied zone into `Z` or `+HH:MM`, or `""` if it is not a zone.
 *
 * Accepts the loose spellings a hand-typed query string produces - `+0530`,
 * `+05`, lower case, surrounding space - because a bookmark with `?tz=+0530`
 * should behave the same as one with `?tz=%2B05%3A30` rather than throwing.
 */
const normalizeZone = (zone) => {
  const raw = String(zone ?? "").trim();

  if (!raw) return "";

  if (/^z$/i.test(raw)) return "Z";

  const m = /^([+-])(\d{2})(?::?(\d{2}))?$/.exec(raw);

  if (!m) return "";

  const hours = Number(m[2]);
  const minutes = m[3] === undefined ? 0 : Number(m[3]);

  if (hours > 14 || minutes > 59) return "";

  return `${m[1]}${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
};

/**
 * A UTC offset in whole minutes, from `Date.prototype.getTimezoneOffset`.
 *
 * That method counts *west* of UTC as positive, which is the opposite sign to
 * every offset anyone writes down, so it is negated here rather than at each
 * call site. In IST `getTimezoneOffset()` reports `-330`, and this returns the
 * `+330` that `formatUtcOffset` turns into `+05:30`.
 */
export const browserUtcOffsetMinutes = () => -new Date().getTimezoneOffset();

/**
 * `browserUtcOffsetMinutes()` as the `+HH:MM` string Postgres wants.
 *
 * Returns `""` rather than throwing when the offset is missing or nonsensical,
 * so the caller always has a bindable value and the SQL falls back on its own.
 */
export const formatUtcOffset = (minutes) => {
  if (!Number.isFinite(minutes)) return "";

  // Real offsets run from -12:00 to +14:00. Anything outside that is not a
  // zone, it is a bug, and binding it would only produce a database error.
  if (Math.abs(minutes) > 14 * 60) return "";

  // Whole minutes throughout; no real zone has a fractional-minute offset.
  const total = Math.trunc(minutes);
  const abs = Math.abs(total);

  return `${total < 0 ? "-" : "+"}${String(Math.floor(abs / 60)).padStart(
    2,
    "0",
  )}:${String(abs % 60).padStart(2, "0")}`;
};

/**
 * Builds the SQL for a record's fulfillment instant and binds the zone that
 * plain values are read in: the caller's, else the store's.
 *
 * A value that carries its own zone is taken as it is. The two cases are kept
 * apart because one cast cannot serve both: shifting a zoned value by the
 * caller's offset moves it by hours. The offset is bound as an interval, since
 * Postgres reads a text "+05:30" with the sign reversed.
 *
 * `params` is the route's shared parameter array - values are appended here so
 * the caller can go on binding its own bounds and keep using the positional
 * placeholders that come back.
 *
 * @returns {{ expression: string, zonePlaceholder: string }}
 */
export const bindFulfillmentInstant = (params, zone) => {
  const normalized = normalizeZone(zone) || storeOffset();

  params.push(normalized === "Z" ? "+00:00" : normalized);

  const zonePlaceholder = `$${params.length}`;
  const saved = `COALESCE(NULLIF("scheduledAt", ''), NULLIF("createdAt", ''))`;

  return {
    expression: `(
      CASE WHEN ${saved} ~* '(Z|[+-][0-9]{2}:?[0-9]{2})$'
        THEN ${saved}::timestamptz
        ELSE ${saved}::timestamp AT TIME ZONE ${zonePlaceholder}::interval
      END
    )`,
    zonePlaceholder,
  };
};
