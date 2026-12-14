import Link from "next/link";
import { CalendarClock, Clock, ArrowRight, CalendarPlus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { withReturnTo } from "@/lib/orders/invoice-share";
import { inr, formatSlot, itemSummary } from "@/components/business/dashboard/format";

export default function ScheduleCard({
  scheduleLabel,
  scheduleSubtitle,
  scheduleHref,
  scheduleRecords,
  canViewOrders,
  isService,
}) {
  return (
    <Card className="rounded-2xl p-3 shadow-none sm:p-3.5 lg:col-span-12">
      <div className="mb-2.5 flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold">
            <CalendarClock className="h-4 w-4 text-muted-foreground" />
            <span>{scheduleLabel}</span>
          </h3>

          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {scheduleSubtitle}
          </p>
        </div>

        {canViewOrders && (
          <Link
            href={scheduleHref}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {scheduleRecords.length === 0 ? (
        <div className="flex items-start gap-3 rounded-xl border border-dashed px-3 py-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <CalendarPlus className="h-4 w-4" />
          </span>

          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-foreground">
              No open {isService ? "appointments" : "bookings"} or orders
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
              Uncompleted bookings and orders will appear here
              automatically.
            </p>
          </div>

          {canViewOrders && (
            <Link
              href={withReturnTo(
                "/business/orders?view=pos",
                "/business",
              )}
              className="shrink-0"
            >
              <Button
                size="sm"
                variant="secondary"
                className="h-8 px-2.5 text-[11px]"
              >
                <CalendarPlus className="mr-1 h-3.5 w-3.5" />
                Add
              </Button>
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {scheduleRecords.slice(0, 4).map((record) => {
            const recordTime = record.scheduledAt || record.createdAt;
            const slot = recordTime ? new Date(recordTime) : null;
            const hasSlot = slot && !Number.isNaN(slot.getTime());

            return (
              <Link
                key={record.id}
                href={withReturnTo(
                  `/business/orders?view=pos&orderId=${encodeURIComponent(record.id)}`,
                  "/business",
                )}
                className="flex min-w-0 items-center gap-2.5 rounded-lg border p-2.5 transition-colors hover:bg-muted/40"
              >
                <span className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-md bg-muted text-foreground">
                  <span className="text-xs font-bold leading-none">
                    {hasSlot
                      ? slot.toLocaleDateString("en-IN", {
                          day: "numeric",
                        })
                      : "--"}
                  </span>
                  <span className="text-[8px] font-semibold uppercase">
                    {hasSlot
                      ? slot.toLocaleDateString("en-IN", {
                          month: "short",
                        })
                      : ""}
                  </span>
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] font-semibold">
                    {record.customer?.name || "Customer"}
                  </span>

                  <span className="flex items-center gap-1 text-[10px] font-medium text-foreground">
                    <Clock className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      {formatSlot(recordTime)}
                    </span>
                  </span>

                  <span className="block truncate text-[10px] text-muted-foreground">
                    {itemSummary(record.items) ||
                      record.mode ||
                      (isService ? "Appointment" : "Booking")}
                  </span>
                </span>

                <span className="shrink-0 text-right">
                  <span className="block text-[11px] font-bold">
                    {inr(record.total)}
                  </span>

                  <span className="mt-0.5 inline-flex rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-medium capitalize text-muted-foreground">
                    {String(record.status || "").replace("_", " ")}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </Card>
  );
}
