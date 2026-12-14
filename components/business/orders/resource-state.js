import { Utensils, BedDouble, Armchair, Car, Monitor, CalendarClock } from "lucide-react";
import { stayDetailsFromOrder } from "@/lib/bookings/stay-details";
import { formatTimeShort } from "@/lib/business/business-hours";
import { parseBookingMoment, getBookingEndMoment } from "./booking-time";
import { formatCalendarDate, formatTime, sameDay } from "./format";

export const RESOURCE_TYPE_META = {
  table: { label: "Table", icon: Utensils },
  room: { label: "Room", icon: BedDouble },
  bed: { label: "Bed", icon: BedDouble },
  seat: { label: "Seat", icon: Armchair },
  chair: { label: "Chair", icon: Armchair },
  parking: { label: "Parking", icon: Car },
  workstation: { label: "Workstation", icon: Monitor },
  other: { label: "Other", icon: Armchair },
  appointment: { label: "Appointment", icon: CalendarClock },
};

export const RESOURCE_LIVE_TONES = {
  reserved: {
    badge: "border-primary/20 bg-primary/5 text-primary",
    dot: "bg-primary",
  },
  partial: {
    badge: "border-warning/30 bg-warning-surface text-warning-foreground",
    dot: "bg-warning",
  },
  vacated: {
    badge: "border-border bg-muted text-muted-foreground",
    dot: "bg-muted-foreground",
  },
  open: {
    badge: "border-success/30 bg-success-surface text-success-foreground",
    dot: "bg-success",
  },
  inactive: {
    badge: "border-border bg-muted text-muted-foreground",
    dot: "bg-muted-foreground/60",
  },
};

/**
 * The live state shown on a resource card:
 *
 *   reserved / partial - one or more units are occupied right now
 *   vacated             - the last booking ended and no booking is active
 *   open                - bookable with no recently ended booking
 *   inactive            - the resource is switched off
 */
export const getResourceLiveState = (resource, now) => {
  const activeFlag = String(resource?.isActive ?? "")
    .trim()
    .toLowerCase();

  if (
    resource?.isActive === false ||
    resource?.isActive === 0 ||
    activeFlag === "false" ||
    activeFlag === "0" ||
    activeFlag === "inactive"
  ) {
    return {
      key: "inactive",
      label: "Inactive",
      detail: "Not taking bookings",
      ...RESOURCE_LIVE_TONES.inactive,
    };
  }

  const capacity = Math.max(1, Number(resource?.stockQty) || 1);

  const bookings = Array.isArray(resource?.todayBookings)
    ? resource.todayBookings
    : [];

  const active = [];
  let lastEnded = null;
  let next = null;
  const nowMs = now.getTime();

  for (const booking of bookings) {
    const start = parseBookingMoment(booking.scheduledAt);

    if (!start) continue;

    const end = getBookingEndMoment(booking);

    if (!end) continue;

    const status = String(booking.status || "")
      .trim()
      .toLowerCase();

    if (status === "cancelled") continue;

    const completed = status === "completed";

    if (completed) {
      const completedAt = parseBookingMoment(booking.updatedAt);
      const endedAt =
        completedAt && completedAt.getTime() <= nowMs
          ? completedAt
          : end.getTime() <= nowMs
            ? end
            : new Date(nowMs);

      if (!lastEnded || endedAt.getTime() > lastEnded.end.getTime()) {
        lastEnded = { booking, start, end: endedAt };
      }

      continue;
    }

    if (start.getTime() <= nowMs && end.getTime() > nowMs) {
      active.push({ booking, start, end });
      continue;
    }

    if (end.getTime() <= nowMs) {
      if (!lastEnded || end.getTime() > lastEnded.end.getTime()) {
        lastEnded = { booking, start, end };
      }

      continue;
    }

    if (!next || start.getTime() < next.start.getTime()) {
      next = { booking, start, end };
    }
  }

  if (active.length > 0) {
    const primary = active.reduce((soonest, current) =>
      current.end.getTime() < soonest.end.getTime() ? current : soonest,
    );

    const stay = stayDetailsFromOrder(primary.booking);

    const detail = stay.checkOut
      ? `Check-out ${formatCalendarDate(stay.checkOut)}${
          stay.checkOutTime ? ` ${formatTimeShort(stay.checkOutTime)}` : ""
        }`
      : `Vacates ${formatTime(primary.end)}`;

    if (active.length >= capacity) {
      return {
        key: "reserved",
        label: "In use",
        detail,
        ...RESOURCE_LIVE_TONES.reserved,
      };
    }

    return {
      key: "partial",
      label: `${active.length}/${capacity} in use`,
      detail,
      ...RESOURCE_LIVE_TONES.partial,
    };
  }

  if (lastEnded) {
    return {
      key: "vacated",
      label: "Vacated",
      detail: formatTime(lastEnded.end),
      detailKind: "vacated",
      upcoming: next
        ? sameDay(next.start, now)
          ? `Next ${formatTime(next.start)}`
          : `Next ${formatCalendarDate(next.start)}`
        : null,
      ...RESOURCE_LIVE_TONES.vacated,
    };
  }

  if (next) {
    return {
      key: "open",
      label: "Available",
      detail: sameDay(next.start, now)
        ? `Next ${formatTime(next.start)}`
        : `Next ${formatCalendarDate(next.start)}`,
      ...RESOURCE_LIVE_TONES.open,
    };
  }

  return {
    key: "open",
    label: "Available",
    detail: "No bookings today",
    ...RESOURCE_LIVE_TONES.open,
  };
};
