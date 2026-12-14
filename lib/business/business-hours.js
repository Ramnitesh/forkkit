/**
 * Shared helpers for per-day business hours.
 *
 * A tenant's `businessHours` can be stored in two shapes:
 *   - Legacy flat:   { open: "09:00", close: "21:00", days: "Mon-Sun" }
 *   - Per-day:       {
 *                       monday:  { open: "09:00", close: "18:00" },
 *                       tuesday: { closed: true },
 *                       ...
 *                       wednesday: {
 *                         open: "09:00",
 *                         close: "21:00",
 *                         break: { start: "13:00", end: "16:00" },
 *                         shift2: { open: "22:00", close: "01:00" },
 *                       },
 *                     }
 *
 * Both shapes carry a lowercase weekday key (monday..sunday). `closed: true`
 * (or missing open/close) marks a day off. `break` optionally holds a break
 * between the day's opening and final closing time; `shift2` optionally holds
 * a second shift, similar to Google Maps "Add hours".
 */

export const WEEK_DAYS = [
  { key: "monday", label: "Monday", short: "Mon" },
  { key: "tuesday", label: "Tuesday", short: "Tue" },
  { key: "wednesday", label: "Wednesday", short: "Wed" },
  { key: "thursday", label: "Thursday", short: "Thu" },
  { key: "friday", label: "Friday", short: "Fri" },
  { key: "saturday", label: "Saturday", short: "Sat" },
  { key: "sunday", label: "Sunday", short: "Sun" },
];

/* Stored representation of an all-day shift (no break, no second shift). */
export const ALL_DAY_OPEN = "00:00";
export const ALL_DAY_CLOSE = "23:59";

/*
 * Hotels and guest houses publish one check-in and one check-out time for the
 * whole property rather than per weekday. They live alongside the weekly
 * hours, but are deliberately NOT weekday keys - `normalizeBusinessHours`
 * keeps them at the top level so `getDayShifts` and the slot engine continue
 * to read only monday..sunday.
 */
export const DEFAULT_CHECK_IN_TIME = "12:00";
export const DEFAULT_CHECK_OUT_TIME = "12:00";

/** Keep only a valid 24h "HH:MM" time, otherwise fall back. */
export function normalizeStayTime(value, fallback) {
  const match = String(value || "").match(/^([01]\d|2[0-3]):([0-5]\d)$/);

  return match ? match[0] : fallback;
}

/** Resolve the property-wide check-in/check-out times for a stay business. */
export function resolveStayTimes(businessHours) {
  return {
    checkIn: normalizeStayTime(
      businessHours?.checkIn,
      DEFAULT_CHECK_IN_TIME,
    ),
    checkOut: normalizeStayTime(
      businessHours?.checkOut,
      DEFAULT_CHECK_OUT_TIME,
    ),
  };
}

/** True when one day is set to run from midnight to the end of the day. */
export function isAllDayHours(day) {
  if (!day || day.closed) return false;

  const open = day.open || day.opening || day.start;
  const close = day.close || day.closing || day.end;

  const hasBreak = Boolean(day.break && (day.break.start || day.break.end));
  const hasShift2 = Boolean(
    day.shift2 && (day.shift2.open || day.shift2.close),
  );

  return (
    open === ALL_DAY_OPEN && close === ALL_DAY_CLOSE && !hasBreak && !hasShift2
  );
}

/**
 * All-day check for a storefront day/date. Goes through the normalizer so a
 * legacy flat `00:00-23:59` schedule and a missing per-day entry resolve the
 * same way as a day saved by the settings toggle.
 */
export function isDayOpenAllDay(businessHours, value) {
  return isAllDayHours(
    normalizeBusinessHours(businessHours)[getDayKey(value)],
  );
}

/**
 * Normalize a tenant's `businessHours` into the per-day shape.
 *
 * Returns an object with:
 *   - `monday`..`sunday` entries shaped as `{ open, close, closed, shift2 }`
 *   - flat `open` / `close` fallbacks (taken from the first open day) that keep
 *     legacy storefront consumers (templates, booking page, cart) working.
 *
 * Days are seeded from the legacy flat `open`/`close` when no per-day data
 * exists yet, so existing stores immediately get a single consistent schedule.
 */
export function normalizeBusinessHours(businessHours) {
  if (!businessHours || typeof businessHours !== "object") {
    businessHours = {};
  }

  const legacyOpen = businessHours.open;
  const legacyClose = businessHours.close;

  const perDay = {};

  for (const { key } of WEEK_DAYS) {
    const day = businessHours[key];

    let normalized;

    if (day && typeof day === "object") {
      const open = day.open || day.opening || day.start || "";

      const close = day.close || day.closing || day.end || "";

      const breakHours =
        day.break && typeof day.break === "object"
          ? {
              start: day.break.start || day.break.from || "",
              end: day.break.end || day.break.to || "",
            }
          : null;

      const shift2 =
        day.shift2 && typeof day.shift2 === "object"
          ? {
              open: day.shift2.open || day.shift2.opening || day.shift2.start || "",
              close: day.shift2.close || day.shift2.closing || day.shift2.end || "",
            }
          : null;

      normalized = {
        open,
        close,
        closed: day.closed === true ? true : !open && !close,
        break: breakHours,
        shift2,
      };
    } else if (legacyOpen || legacyClose) {
      normalized = {
        open: legacyOpen || "",
        close: legacyClose || "",
        closed: false,
        break: null,
        shift2: null,
      };
    } else {
      normalized = {
        open: "",
        close: "",
        closed: true,
        break: null,
        shift2: null,
      };
    }

    perDay[key] = normalized;
  }

  /*
   * Flat `open`/`close` mirrors let legacy consumers (storefront templates,
   * booking page, cart) keep working with the first day's schedule.
   */
  const firstOpen = WEEK_DAYS.map(({ key }) => perDay[key]).find(
    (d) => !d.closed && d.open && d.close,
  );

  const stayTimes = resolveStayTimes(businessHours);

  return {
    ...perDay,
    open: firstOpen ? firstOpen.open : "",
    close: firstOpen ? firstOpen.close : "",
    checkIn: stayTimes.checkIn,
    checkOut: stayTimes.checkOut,
  };
}

/**
 * Remove a break interval from one shift, leaving any bookable portions.
 */
function subtractBreakFromShift(shiftOpen, shiftClose, breakStart, breakEnd) {
  if (
    !breakStart ||
    !breakEnd ||
    breakEnd <= breakStart ||
    breakEnd <= shiftOpen ||
    breakStart >= shiftClose
  ) {
    return [{ open: shiftOpen, close: shiftClose }];
  }

  const available = [];

  if (breakStart > shiftOpen) {
    available.push({ open: shiftOpen, close: breakStart });
  }

  if (breakEnd < shiftClose) {
    available.push({ open: breakEnd, close: shiftClose });
  }

  return available;
}

/**
 * Resolve the bookable time windows (shifts) for a specific day.
 *
 * Each shift is split around an optional break when the break overlaps it.
 * A break in the closed gap between shifts does not affect bookable hours.
 * Closed days return `[]`.
 * Days without a per-day entry fall back to the legacy flat `open`/`close`.
 */
export function getDayShifts(businessHours, value) {
  if (!businessHours || typeof businessHours !== "object") {
    return [];
  }

  const day = businessHours[getDayKey(value)];

  if (day && typeof day === "object") {
    if (day.closed === true) {
      return [];
    }

    const shifts = [];

    const open = day.open || day.opening || day.start;

    const close = day.close || day.closing || day.end;
    const breakStart = day.break?.start || day.break?.from;
    const breakEnd = day.break?.end || day.break?.to;

    if (open && close) {
      shifts.push(
        ...subtractBreakFromShift(open, close, breakStart, breakEnd),
      );
    }

    const secondShift = day.shift2;

    if (secondShift && typeof secondShift === "object") {
      const secondOpen =
        secondShift.open || secondShift.opening || secondShift.start;

      const secondClose =
        secondShift.close || secondShift.closing || secondShift.end;

      if (secondOpen && secondClose) {
        shifts.push(
          ...subtractBreakFromShift(
            secondOpen,
            secondClose,
            breakStart,
            breakEnd,
          ),
        );
      }
    }

    return shifts;
  }

  // Legacy flat fallback.
  if (businessHours.open && businessHours.close) {
    return [{ open: businessHours.open, close: businessHours.close }];
  }

  return [];
}

/**
 * Parse a 24h "HH:MM" time into minutes since midnight. Returns `null` for
 * anything that isn't a parseable time.
 */
function timeToMinutes(time) {
  const [hours, minutes] = String(time || "")
    .split(":")
    .map(Number);

  if (Number.isNaN(hours)) return null;

  return hours * 60 + (Number.isNaN(minutes) ? 0 : minutes);
}

/**
 * True when a schedule covers every day from midnight to midnight - a business
 * that is effectively always open (e.g. a shop taking online orders, or a
 * 24-hour hotel desk). Used to hide pointless "opening hours" labels on
 * storefronts that never show as closed.
 *
 * A break or a second shift means the day isn't fully covered, so those
 * schedules are never treated as around-the-clock.
 */
export function isOpenAroundTheClock(businessHours) {
  if (!businessHours || typeof businessHours !== "object") return false;

  const normalized = normalizeBusinessHours(businessHours);

  return WEEK_DAYS.every(({ key }) => {
    const day = normalized[key];

    if (!day || day.closed) return false;

    const open = timeToMinutes(day.open);
    const close = timeToMinutes(day.close);

    // Open at midnight and running to 23:59 or later counts as all day.
    if (open !== 0 || close === null || close < 23 * 60 + 59) return false;

    const hasBreak = day.break && (day.break.start || day.break.end);

    return !hasBreak;
  });
}

/**
 * Format a 24h "HH:MM" time compactly as 12h: "9 AM", "9:30 PM".
 */
export function formatTimeShort(time) {
  const [hours, minutes] = String(time || "")
    .split(":")
    .map(Number);

  if (Number.isNaN(hours)) return time || "";

  const period = hours >= 12 ? "PM" : "AM";

  const displayHour = hours % 12 || 12;

  return minutes
    ? `${displayHour}:${String(minutes).padStart(2, "0")} ${period}`
    : `${displayHour} ${period}`;
}

/**
 * Resolve today's schedule as typed, time-ordered segments for display:
 *   [{ type: "shift", open, close },
 *    { type: "break", open, close },
 *    { type: "shift2", open, close }]
 *
 * Closed days return `{ closed: true, segments: [] }`. Days without a
 * per-day entry fall back to the legacy flat `open`/`close`.
 */
export function getDayHoursDetail(businessHours, value) {
  if (!businessHours || typeof businessHours !== "object") {
    return { closed: true, segments: [] };
  }

  const day = businessHours[getDayKey(value)];

  if (!day || typeof day !== "object") {
    // Legacy flat fallback.
    if (businessHours.open && businessHours.close) {
      return {
        closed: false,
        segments: [
          { type: "shift", open: businessHours.open, close: businessHours.close },
        ],
      };
    }

    return { closed: true, segments: [] };
  }

  if (day.closed === true) {
    return { closed: true, segments: [] };
  }

  const open = day.open || day.opening || day.start;

  const close = day.close || day.closing || day.end;

  const secondShift = day.shift2;
  const secondOpen =
    secondShift?.open || secondShift?.opening || secondShift?.start;
  const secondClose =
    secondShift?.close || secondShift?.closing || secondShift?.end;
  const shifts = [
    ...(open && close ? [{ type: "shift", open, close }] : []),
    ...(secondOpen && secondClose
      ? [{ type: "shift2", open: secondOpen, close: secondClose }]
      : []),
  ];
  const breakStart = day.break?.start || day.break?.from;
  const breakEnd = day.break?.end || day.break?.to;
  const lastClose =
    secondClose && (!close || secondClose > close) ? secondClose : close;
  const showBreak =
    breakStart &&
    breakEnd &&
    open &&
    lastClose &&
    breakEnd > breakStart &&
    breakStart >= open &&
    breakEnd <= lastClose;

  const segments = [];

  for (const shift of shifts) {
    const available = showBreak
      ? subtractBreakFromShift(shift.open, shift.close, breakStart, breakEnd)
      : [{ open: shift.open, close: shift.close }];

    segments.push(
      ...available.map((part) => ({ ...part, type: shift.type })),
    );
  }

  if (showBreak) {
    const overlapsAnyShift = shifts.some(
      (shift) => breakEnd > shift.open && breakStart < shift.close,
    );

    segments.push({
      type: "break",
      open: breakStart,
      close: breakEnd,
      inClosedGap: !overlapsAnyShift,
    });
  }

  segments.sort((a, b) => a.open.localeCompare(b.open));

  return { closed: false, segments };
}

/**
 * Return the lowercase weekday key (monday..sunday) for a Date, a weekday
 * key ("monday") or a "YYYY-MM-DD" string.
 */
export function getDayKey(value) {
  /*
   * Already a weekday key - return it as-is.
   */
  if (
    typeof value === "string" &&
    WEEK_DAYS.some(({ key }) => key === value)
  ) {
    return value;
  }

  const date =
    typeof value === "string" ? new Date(`${value}T00:00:00`) : value;

  return date
    ? date.toLocaleDateString("en-US", { weekday: "long" }).toLowerCase()
    : new Date().toLocaleDateString("en-US", { weekday: "long" }).toLowerCase();
}

/**
 * Resolve the open/close times for a specific day from per-day business hours.
 *
 * An explicitly closed day returns `null`. Days without a per-day entry fall
 * back to the legacy flat `open`/`close`.
 */
export function getDayHours(businessHours, value) {
  if (!businessHours || typeof businessHours !== "object") {
    return null;
  }

  const day = businessHours[getDayKey(value)];

  if (day && typeof day === "object") {
    // Explicit per-day record wins - even when it means "closed".
    if (day.closed === true) {
      return null;
    }

    const open = day.open || day.opening || day.start;

    const close = day.close || day.closing || day.end;

    if (open && close) {
      return { open, close };
    }

    return null;
  }

  // Legacy flat fallback.
  if (businessHours.open && businessHours.close) {
    return { open: businessHours.open, close: businessHours.close };
  }

  return null;
}

/**
 * Short, live status line for headers: "Open now · Closes at 9 PM",
 * "Break time · Reopens at 4 PM", "Closed now · Opens tomorrow at 9 AM".
 *
 * Uses today's typed segments (shift / break / second shift) and resolves the
 * next opening day when everything for today is over.
 */
export function getBusinessStatusLabel(businessHours, value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  const currentMinutes = date.getHours() * 60 + date.getMinutes();
  const detail = getDayHoursDetail(businessHours, date);

  if (detail.closed || !detail.segments.length) {
    return { state: "closed", label: "Closed today" };
  }

  const segments = detail.segments;

  const isWithin = (segment) => {
    const start = timeToMinutes(segment.open);
    const end = timeToMinutes(segment.close);

    if (start === null || end === null) return false;

    // A close earlier than the open means the shift runs past midnight.
    return end > start
      ? currentMinutes >= start && currentMinutes < end
      : currentMinutes >= start || currentMinutes < end;
  };

  const activeBreak = segments.find(
    (segment) =>
      segment.type === "break" && !segment.inClosedGap && isWithin(segment),
  );

  if (activeBreak) {
    const breakEndMinutes = timeToMinutes(activeBreak.close);
    const reopeningShift = segments.find(
      (segment) =>
        segment.type !== "break" &&
        timeToMinutes(segment.open) >= breakEndMinutes,
    );

    if (reopeningShift) {
      return {
        state: "break",
        label: `Break time · Reopens at ${formatTimeShort(reopeningShift.open)}`,
      };
    }

    const tomorrow = new Date(date);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowShift = getDayHoursDetail(businessHours, tomorrow).segments.find(
      (segment) => segment.type !== "break",
    );

    return {
      state: "break",
      label: tomorrowShift
        ? `Break time · Reopens tomorrow at ${formatTimeShort(tomorrowShift.open)}`
        : `Break time · Ends at ${formatTimeShort(activeBreak.close)}`,
    };
  }

  const activeShift = segments.find(
    (segment) => segment.type !== "break" && isWithin(segment),
  );

  if (activeShift) {
    return {
      state: "open",
      label: `Open now · Closes at ${formatTimeShort(activeShift.close)}`,
    };
  }

  const nextShiftToday = segments.find(
    (segment) =>
      segment.type !== "break" &&
      timeToMinutes(segment.open) > currentMinutes,
  );

  if (nextShiftToday) {
    return {
      state: "closed",
      label: `Closed now · Opens at ${formatTimeShort(nextShiftToday.open)}`,
    };
  }

  const tomorrow = new Date(date);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const nextShift = getDayHoursDetail(businessHours, tomorrow).segments.find(
    (segment) => segment.type !== "break",
  );

  return {
    state: "closed",
    label: `Closed now · Opens tomorrow at ${formatTimeShort(nextShift?.open || segments[0].open)}`,
  };
}