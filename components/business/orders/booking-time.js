import { DEFAULT_DURATION_MINUTES, addMinutes } from "./format";

/**
 * Parse the mixed timestamp shapes this app stores without forcing a
 * date-only value through UTC midnight (which is the previous day in IST).
 */
export const parseBookingMoment = (value) => {
  if (!value) return null;

  const raw = String(value);

  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? new Date(`${raw}T12:00:00`)
    : new Date(raw);

  return Number.isNaN(date.getTime()) ? null : date;
};

export const getBookingEndMoment = (booking) => {
  const start = parseBookingMoment(booking?.scheduledAt);

  if (!start) return null;

  /*
   * A stay is blocked until the end of its check-out day. The exact
   * check-out hour belongs to the property, but keeping the room marked
   * occupied through the checkout date is safer than showing it free at
   * midnight while the guest may still be in it.
   */
  if (booking?.checkOut) {
    const raw = String(booking.checkOut);

    return /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ? new Date(`${raw}T23:59:59`)
      : parseBookingMoment(raw);
  }

  const itemDuration =
    booking?.items?.[0]?.duration ?? booking?.items?.[0]?.durationMinutes;

  return getScheduledEnd({
    ...booking,
    duration: itemDuration ?? booking?.duration,
  });
};

// ============================================================
// DURATION / END TIME
// ============================================================
export const getDurationMinutes = (record) => {
  const possibleValues = [
    record?.durationMinutes,
    record?.serviceDuration,
    record?.appointmentDuration,
    record?.bookingDuration,
    record?.duration,
  ];

  for (const value of possibleValues) {
    const minutes = Number(value);

    if (Number.isFinite(minutes) && minutes > 0) {
      return minutes;
    }
  }

  return DEFAULT_DURATION_MINUTES;
};

export const getScheduledEnd = (record) => {
  if (!record?.scheduledAt) {
    return null;
  }

  const explicitEnd =
    record?.scheduledEndAt ||
    record?.scheduledEnd ||
    record?.endAt ||
    record?.endTime;

  if (explicitEnd) {
    const start = new Date(record.scheduledAt);
    let end = new Date(explicitEnd);

    if (!Number.isNaN(end.getTime())) {
      /*
       * If the API provides only a time such as "11:30",
       * combine it with the scheduled date.
       */
      if (
        typeof explicitEnd === "string" &&
        /^\d{1,2}:\d{2}/.test(explicitEnd)
      ) {
        const [hours, minutes] = explicitEnd
          .split(":")
          .map((value) => Number(value));

        end = new Date(start);
        end.setHours(hours, minutes, 0, 0);
      }

      /*
       * Protect against an end time that is accidentally
       * before the start time.
       */
      if (end > start) {
        return end;
      }
    }
  }

  return addMinutes(record.scheduledAt, getDurationMinutes(record));
};

// ============================================================
// OVERLAP HELPERS
// ============================================================
export const recordsOverlap = (a, b) => {
  if (!a?.scheduledAt || !b?.scheduledAt) {
    return false;
  }

  const startA = new Date(a.scheduledAt);
  const endA = getScheduledEnd(a);

  const startB = new Date(b.scheduledAt);
  const endB = getScheduledEnd(b);

  if (
    Number.isNaN(startA.getTime()) ||
    Number.isNaN(endA?.getTime()) ||
    Number.isNaN(startB.getTime()) ||
    Number.isNaN(endB?.getTime())
  ) {
    return false;
  }

  return startA < endB && endA > startB;
};

export const getOverlapCount = (record, records) => {
  return records.filter(
    (other) =>
      String(other.id) !== String(record.id) && recordsOverlap(record, other),
  ).length;
};
