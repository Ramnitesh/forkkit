"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMonthYear } from "./format";
import { MonthGrid } from "./month-grid";
import { DayDetail } from "./day-detail";

export function BookingCalendar({
  goResourceToday,
  goResourceMonth,
  resourceCalendarMonth,
  resourceGridDays,
  resourceCalendarBookings,
  resourceCalendarDate,
  setResourceCalendarDate,
  resourceSelectedDate,
  resourceDayBookings,
  openResourceBookingOrder,
  statusConfig,
  staffNameById,
}) {
  return (
    <div className="space-y-2">
      {/* COMPACT MONTH NAV */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-2 shadow-none">
        <Button
          variant="outline"
          size="sm"
          onClick={goResourceToday}
          className="h-8 rounded-lg px-3 text-xs font-semibold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
        >
          Today
        </Button>

        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous month"
            onClick={() => goResourceMonth(-1)}
            className="h-8 w-8 rounded-lg"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>

          <div className="min-w-[112px] text-center text-sm font-bold text-foreground">
            {formatMonthYear(resourceCalendarMonth)}
          </div>

          <Button
            variant="outline"
            size="icon"
            aria-label="Next month"
            onClick={() => goResourceMonth(1)}
            className="h-8 w-8 rounded-lg"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* MONTH GRID */}
      <MonthGrid
        resourceGridDays={resourceGridDays}
        resourceCalendarBookings={resourceCalendarBookings}
        resourceCalendarDate={resourceCalendarDate}
        setResourceCalendarDate={setResourceCalendarDate}
      />

      {/* SELECTED DAY DETAIL - additional details for the
          bookings that fall on the clicked day */}
      <DayDetail
        resourceSelectedDate={resourceSelectedDate}
        resourceDayBookings={resourceDayBookings}
        resourceCalendarDate={resourceCalendarDate}
        openResourceBookingOrder={openResourceBookingOrder}
        statusConfig={statusConfig}
        staffNameById={staffNameById}
      />
    </div>
  );
}
