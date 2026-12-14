"use client";

import { CalendarDays, AlertTriangle, UserCheck, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { hasStayDetails, formatStaySummary, stayDetailsFromOrder } from "@/lib/bookings/stay-details";
import OrderStatusBadge from "@/components/business/orders/OrderStatusBadge";
import { formatCalendarDate, formatDayName, formatTime, inr } from "./format";
import { getOverlapCount, getScheduledEnd, getDurationMinutes } from "./booking-time";

export function DayDetail({
  resourceSelectedDate,
  resourceDayBookings,
  resourceCalendarDate,
  openResourceBookingOrder,
  statusConfig,
  staffNameById,
}) {
  return (
    <Card className="overflow-hidden rounded-xl border border-border bg-card shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-gradient-to-r from-white to-orange-50/50 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <CalendarDays className="h-3.5 w-3.5" />
          </span>

          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-foreground">
              {formatCalendarDate(resourceSelectedDate)}
            </div>

            <div className="text-[10px] text-muted-foreground">
              {formatDayName(resourceSelectedDate)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Badge
            variant="outline"
            className="px-1.5 py-0 text-[10px]"
          >
            {resourceDayBookings.length} booking
            {resourceDayBookings.length === 1 ? "" : "s"}
          </Badge>

          {(() => {
            const overlapCount = resourceDayBookings.filter(
              (record) =>
                getOverlapCount(record, resourceDayBookings) >
                0,
            ).length;

            if (overlapCount === 0) return null;

            return (
              <Badge className="bg-primary/10 px-1.5 py-0 text-[10px] text-warning-foreground hover:bg-primary/10 dark:bg-warning-surface dark:text-primary/70">
                <AlertTriangle className="mr-1 h-3 w-3" />
                {overlapCount} overlap
              </Badge>
            );
          })()}
        </div>
      </div>

      {resourceDayBookings.length === 0 ? (
        <div className="px-4 py-6 text-center">
          <CalendarDays className="mx-auto mb-1.5 h-6 w-6 text-muted-foreground/60" />

          <p className="text-xs font-semibold text-foreground">
            No bookings
          </p>

          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Nothing scheduled for this day.
          </p>
        </div>
      ) : (
        <div className="divide-y">
          {resourceDayBookings.map((record, rowIndex) => {
            const customer = record.customer || {};
            const staySummary = hasStayDetails(record)
              ? formatStaySummary(
                  stayDetailsFromOrder(record),
                  { includeTimes: true },
                )
              : "";
            const end = getScheduledEnd(record);
            const hasOverlap =
              getOverlapCount(record, resourceDayBookings) >
              0;
            const recordStatus =
              record.bookingStatus ||
              record.orderStatus ||
              "";

            return (
              <button
                key={
                  record.bookingId ||
                  record.orderId ||
                  `${resourceCalendarDate}-${rowIndex}`
                }
                type="button"
                onClick={() =>
                  record.orderId
                    ? openResourceBookingOrder(record)
                    : undefined
                }
                className="group w-full px-3 py-2 text-left transition hover:bg-primary/5/50"
              >
                <div
                  className={[
                    "grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[76px_minmax(0,1fr)_auto]",
                    hasOverlap
                      ? "border-l-2 border-l-warning bg-primary/5/30 dark:bg-warning-surface/10"
                      : "border-l-2 border-l-transparent",
                  ].join(" ")}
                >
                  <div>
                    <div className="text-xs font-bold tabular-nums">
                      {formatTime(record.scheduledAt)}
                    </div>

                    <div className="text-[10px] text-muted-foreground">
                      {record.checkOut
                        ? `→ ${formatCalendarDate(record.checkOut)}`
                        : end
                          ? `to ${formatTime(end)}`
                          : "—"}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-semibold">
                        {customer.name || "Unknown customer"}
                      </span>

                      <OrderStatusBadge
                        status={recordStatus}
                        mode={record.mode}
                        config={statusConfig}
                        className="px-1.5 py-0 text-[10px]"
                      />

                      {hasOverlap && (
                        <Badge className="bg-primary/10 px-1.5 py-0 text-[9px] text-warning-foreground hover:bg-primary/10 dark:bg-warning-surface dark:text-primary/70">
                          Overlap
                        </Badge>
                      )}
                    </div>

                    <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[10px] text-muted-foreground">
                      <span className="truncate">
                        {customer.phone || "No phone"}
                      </span>

                      {record.assignedStaffId &&
                        staffNameById(
                          record.assignedStaffId,
                        ) && (
                          <span className="inline-flex items-center gap-0.5">
                            <UserCheck className="h-2.5 w-2.5" />
                            {staffNameById(
                              record.assignedStaffId,
                            )}
                          </span>
                        )}

                      {Number(record.orderCount) > 0 && (
                        <span>
                          {record.orderCount} linked order
                          {record.orderCount === 1 ? "" : "s"}
                        </span>
                      )}

                      {staySummary ? (
                        <span
                          title={staySummary}
                          className="truncate"
                        >
                          {staySummary}
                        </span>
                      ) : Number(record.nights) > 0 ? (
                        <span>
                          {record.nights} night
                          {record.nights === 1 ? "" : "s"}
                        </span>
                      ) : (
                        <span>
                          {getDurationMinutes(record)} min
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 text-right">
                    <div className="text-sm font-medium tabular-nums">
                      {inr(record.total ?? record.orderTotal)}
                    </div>

                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );
}
