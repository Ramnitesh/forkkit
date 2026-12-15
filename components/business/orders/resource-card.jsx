"use client";

import { CalendarDays, Clock, Users } from "lucide-react";

/* Colour of the icon tile and the left accent, by live state. */
const TONE = {
  reserved: { bar: "bg-primary", tile: "bg-primary text-primary-foreground" },
  partial: { bar: "bg-warning", tile: "bg-warning text-primary-foreground" },
  vacated: { bar: "bg-muted-foreground", tile: "bg-muted text-foreground" },
  open: { bar: "bg-success", tile: "bg-success-surface text-success" },
  inactive: { bar: "bg-border", tile: "bg-muted text-muted-foreground" },
  unmapped: { bar: "bg-warning", tile: "bg-warning-surface text-warning-foreground" },
};

/* The line under the status: when it frees up, when it was vacated, or what is next. */
function timeLine(live) {
  if (!live.detail || live.detail === "No bookings today") return null;
  if (live.key === "reserved" || live.key === "partial") return /^(Check-out|Vacates)/.test(live.detail) ? live.detail.replace(/^Vacates/, "Free at") : live.detail;
  if (live.key === "vacated") return [`Vacated ${live.detail}`, live.upcoming].filter(Boolean).join(" · ");
  return live.detail;
}

/* The body of a resource tile: what it is, its live status, and today's numbers. */
export function ResourceCard({ openResourceBookings, resource, isSelected, isUnmapped, Icon, live, todayCount }) {
  const tone = TONE[isUnmapped ? "unmapped" : live.key] || TONE.open;
  const price = Number(resource.price || 0);
  const seats = Number(resource.capacity) || 0;
  const units = Number(resource.stockQty) || 0;
  const line = isUnmapped ? null : timeLine(live);

  return (
    <button
      type="button"
      onClick={() => openResourceBookings(resource)}
      aria-expanded={isSelected}
      className="relative flex flex-1 flex-col gap-2.5 p-2.5 pl-3.5 text-left sm:gap-3 sm:p-3 sm:pl-4"
    >
      <span className={`absolute inset-y-0 left-0 w-1 ${tone.bar}`} aria-hidden="true" />

      <div className="flex flex-col items-center gap-2 text-center">
        <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl sm:h-16 sm:w-16 ${tone.tile}`}>
          <Icon className="h-7 w-7 sm:h-8 sm:w-8" />
        </span>
        <div className="min-w-0 max-w-full">
          <p className="truncate text-sm font-semibold text-foreground">{resource.name}</p>
          {resource.zone && <p className="truncate text-xs text-muted-foreground">{resource.zone}</p>}
        </div>
      </div>

      <div className="flex flex-col items-center gap-1">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
            isUnmapped ? "border-warning/30 bg-warning-surface text-warning-foreground" : live.badge
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${isUnmapped ? "bg-warning" : live.dot}`} />
          {live.label}
        </span>
        {line && (
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="h-3 w-3 shrink-0" />
            <span className="truncate">{line}</span>
          </p>
        )}
      </div>

      <div className="flex items-center flex-wrap justify-between gap-x-2 gap-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground">
        <span className="flex min-w-0 items-center gap-3">
          <span className="flex items-center gap-1" title="Bookings today">
            <CalendarDays className="h-3.5 w-3.5" />
            <b className="font-semibold text-foreground">{isUnmapped ? resource.bookingsTotal || 0 : todayCount}</b>
            {isUnmapped ? "total" : "today"}
          </span>
          {!isUnmapped && seats > 0 && (
            <span className="flex items-center gap-1" title="Seats">
              <Users className="h-3.5 w-3.5" />
              {seats}
            </span>
          )}
          {!isUnmapped && units > 1 && <span>{units} units</span>}
        </span>
        {!isUnmapped && price > 0 && (
          <span className="shrink-0 text-sm font-bold tabular-nums text-foreground">₹{price.toLocaleString("en-IN")}</span>
        )}
      </div>
      {isUnmapped && <p className="text-center text-[11px] leading-tight text-muted-foreground">Bookings not linked to a resource</p>}
    </button>
  );
}
