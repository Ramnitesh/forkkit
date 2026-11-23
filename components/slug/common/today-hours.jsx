"use client";

import { useMemo } from "react";
import { Coffee, Clock, Moon } from "lucide-react";
import {
  getDayHoursDetail,
  formatTimeShort,
  isDayOpenAllDay,
} from "@/lib/business-hours";

/**
 * Compact, color-coded summary of TODAY's schedule for hero areas:
 *
 *   9 AM - 1 PM · ☕ 1 PM - 4 PM · 4 PM - 9 PM · 🌙 10 PM - 1 AM
 *
 *   - shift    → emerald with green dot
 *   - break    → amber with coffee icon
 *   - shift2   → violet with moon icon
 *
 * `variant="dark"` styles chips for dark hero backgrounds (default);
 * `variant="light"` for white/light cards.
 */
export default function TodayHours({
  businessHours,
  variant = "dark",
  className = "",
}) {
  const detail = useMemo(
    () => getDayHoursDetail(businessHours, new Date()),
    [businessHours],
  );

  const allDay = useMemo(
    () => isDayOpenAllDay(businessHours, new Date()),
    [businessHours],
  );

  const segments = detail.closed ? [] : detail.segments;

  const isLight = variant === "light";

  if (allDay) {
    return (
      <span className={`inline-flex flex-wrap items-center gap-x-1.5 gap-y-1 ${className}`}>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${ isLight ? "bg-emerald-50 text-emerald-600" : "bg-emerald-400/20 text-emerald-200" }`}
        >
          <Clock className="h-3 w-3" />
          Open 24 hours
        </span>
      </span>
    );
  }

  if (!segments.length) {
    return (
      <span className={`inline-flex items-center gap-1 ${className}`}>
        <Clock className="h-3.5 w-3.5" />
        Closed today
      </span>
    );
  }

  const chipClass = {
    break: isLight
      ? "bg-amber-50 text-amber-600"
      : "bg-amber-400/20 text-amber-200",
    shift2: isLight
      ? "bg-violet-50 text-violet-600"
      : "bg-violet-400/20 text-violet-200",
    shift: isLight
      ? "bg-emerald-50 text-emerald-600"
      : "bg-emerald-400/20 text-emerald-200",
  };

  return (
    <span
      className={`inline-flex flex-wrap items-center gap-x-1.5 gap-y-1 ${className}`}
    >
      {segments.map((segment, index) => {
        const label = `${formatTimeShort(segment.open)} - ${formatTimeShort(segment.close)}`;

        if (segment.type === "break") {
          return (
            <span
              key={index}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${chipClass.break}`}
            >
              <Coffee className="h-3 w-3" />
              {label}
            </span>
          );
        }

        if (segment.type === "shift2") {
          return (
            <span
              key={index}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${chipClass.shift2}`}
            >
              <Moon className="h-3 w-3" />
              {label}
            </span>
          );
        }

        return (
          <span
            key={index}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${chipClass.shift}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${ isLight ? "bg-emerald-500" : "bg-emerald-300" }`}
            />
            {label}
          </span>
        );
      })}
    </span>
  );
}
