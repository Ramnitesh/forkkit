"use client";

import { AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { getDateKey, sameDay, formatTime } from "./format";
import { getOverlapCount } from "./booking-time";

export function MonthGrid({
  resourceGridDays,
  resourceCalendarBookings,
  resourceCalendarDate,
  setResourceCalendarDate,
}) {
  return (
    <Card className="overflow-hidden rounded-xl border border-border bg-card shadow-none">
      <div className="grid grid-cols-7 border-b border-border bg-muted/80">
        {[
          "Mon",
          "Tue",
          "Wed",
          "Thu",
          "Fri",
          "Sat",
          "Sun",
        ].map((day) => (
          <div
            key={day}
            className="border-r border-border px-1 py-1.5 text-center text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/60 last:border-r-0 sm:text-[10px]"
          >
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {resourceGridDays.map((date, index) => {
          if (!date) {
            return (
              <div
                key={`empty-${index}`}
                className="min-h-[44px] border-b border-r border-border bg-muted/40 sm:min-h-[62px]"
              />
            );
          }

          const dayKey = getDateKey(date);
          const dayList =
            resourceCalendarBookings[dayKey] || [];
          const dayHasOverlap = dayList.some(
            (record) => getOverlapCount(record, dayList) > 0,
          );
          const dayIsSelected =
            resourceCalendarDate === dayKey;
          const dayIsToday = sameDay(date, new Date());

          return (
            <button
              key={dayKey}
              type="button"
              onClick={() => setResourceCalendarDate(dayKey)}
              className={[
                "min-h-[44px] border-b border-r border-border p-0.5 text-left transition sm:min-h-[62px] sm:p-1",
                "hover:bg-primary/5/60",
                dayIsSelected
                  ? "bg-primary/5 ring-2 ring-inset ring-warning"
                  : "",
              ].join(" ")}
            >
              <div className="flex items-center justify-between gap-0.5">
                <span
                  className={[
                    "flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold",
                    dayIsToday
                      ? "bg-primary text-primary-foreground text-primary-foreground shadow-none"
                      : "text-foreground",
                  ].join(" ")}
                >
                  {date.getDate()}
                </span>

                {dayHasOverlap && (
                  <AlertTriangle className="h-2.5 w-2.5 shrink-0 text-primary" />
                )}
              </div>

              {dayList.length > 0 && (
                <div className="mt-0.5 space-y-0.5">
                  {dayList.slice(0, 2).map((record, row) => {
                    const overlap =
                      getOverlapCount(record, dayList) > 0;

                    return (
                      <div
                        key={
                          record.bookingId ||
                          record.orderId ||
                          row
                        }
                        className={[
                          "truncate rounded px-1 py-0.5 text-[9px] font-medium leading-tight",
                          overlap
                            ? "bg-primary/10 text-warning-foreground dark:bg-warning-surface/60 dark:text-primary/70"
                            : "border border-primary/10 bg-primary/5 text-primary",
                        ].join(" ")}
                      >
                        {formatTime(record.scheduledAt)}
                        {record.customer?.name
                          ? ` · ${record.customer.name}`
                          : ""}
                      </div>
                    );
                  })}

                  {dayList.length > 2 && (
                    <div className="px-1 text-[9px] text-muted-foreground">
                      +{dayList.length - 2} more
                    </div>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </Card>
  );
}
