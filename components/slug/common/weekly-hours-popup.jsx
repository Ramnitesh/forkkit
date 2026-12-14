"use client";

import { useMemo } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Coffee,
  Moon,
} from "lucide-react";
import {
  WEEK_DAYS,
  getDayHoursDetail,
  getDayKey,
  formatTimeShort,
  isDayOpenAllDay,
} from "@/lib/business/business-hours";

/**
 * Clickable trigger + small popup listing the full week's working hours in
 * a compact, color-coded view:
 *
 *   - green  - open shifts
 *   - amber  - break during either shift or in the gap (coffee icon)
 *   - violet - second shift (moon icon)
 *   - red    - closed day
 *
 * The trigger (`children`) is rendered as-is; style it from the parent.
 */
export default function WeeklyHoursPopup({ businessHours, children }) {
  const todayKey = useMemo(() => getDayKey(new Date()), []);

  const rows = useMemo(
    () =>
      WEEK_DAYS.map(({ key, short }) => ({
        key,
        short,
        detail: getDayHoursDetail(businessHours, key),
        allDay: isDayOpenAllDay(businessHours, key),
      })),
    [businessHours],
  );

  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={8}
        className="w-64 rounded-xl p-3"
      >
        <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Working hours
        </p>

        <ul className="space-y-0.5">
          {rows.map(({ key, short, detail, allDay }) => {
            const isToday = key === todayKey;

            return (
              <li
                key={key}
                className={`flex items-start justify-between gap-3 rounded-lg px-2 py-1.5 text-sm ${ isToday ? "bg-slate-100" : "" }`}
              >
                <span
                  className={`shrink-0 pt-0.5 text-xs font-semibold uppercase ${ isToday ? "text-slate-900" : "text-slate-500" }`}
                >
                  {short}
                </span>

                {allDay ? (
                  <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-emerald-600">
                    Open 24 hours
                  </span>
                ) : detail.closed ? (
                  <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-500">
                    Closed
                  </span>
                ) : (
                  <div className="flex flex-col items-end gap-0.5">
                    {detail.segments.map((segment, index) => {
                      if (segment.type === "break") {
                        return (
                          <span
                            key={index}
                            className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-600"
                          >
                            <Coffee className="h-3 w-3" />
                            {formatTimeShort(segment.open)} -{" "}
                            {formatTimeShort(segment.close)}
                          </span>
                        );
                      }

                      if (segment.type === "shift2") {
                        return (
                          <span
                            key={index}
                            className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-600"
                          >
                            <Moon className="h-3 w-3" />
                            {formatTimeShort(segment.open)} -{" "}
                            {formatTimeShort(segment.close)}
                          </span>
                        );
                      }

                      return (
                        <span
                          key={index}
                          className="rounded-full px-2 py-0.5 text-[11px] font-medium text-emerald-600"
                        >
                          {formatTimeShort(segment.open)} -{" "}
                          {formatTimeShort(segment.close)}
                        </span>
                      );
                    })}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
