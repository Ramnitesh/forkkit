"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Receipt, ChevronRight } from "lucide-react";
import { hasStayDetails, formatStaySummary, stayDetailsFromOrder } from "@/lib/bookings/stay-details";
import { stageKeyForStatus } from "@/lib/orders/order-status-config";
import { STAGE_THEMES, DEFAULT_STAGE_THEME, getPaymentState } from "./stage-theme";
import { formatRowTime, formatRowDate, formatCalendarDate, inr } from "./format";
import { getDurationMinutes } from "./booking-time";

export function BookingTable({
  paged,
  stages,
  bookingSteps,
  openResourceBookingOrder,
  isSalon,
  openInvoice,
}) {
  return (
    <div className="hidden overflow-x-auto lg:block">
      <Table className="min-w-full">
        <TableHeader className="bg-muted">
          <TableRow>
            <TableHead className="px-4 text-[11px] font-semibold uppercase tracking-wide w-72"
              scope="col"
            >
              Order / Customer Details
            </TableHead>
            <TableHead className="px-4 text-[11px] font-semibold uppercase tracking-wide w-56"
              scope="col"
            >
              Lifecycle Progression
            </TableHead>
            <TableHead className="px-4 text-[11px] font-semibold uppercase tracking-wide"
              scope="col"
            >
              Schedule &amp; Duration
            </TableHead>
            <TableHead className="px-4 text-[11px] font-semibold uppercase tracking-wide text-center"
              scope="col"
            >
              Items
            </TableHead>
            <TableHead className="px-4 text-[11px] font-semibold uppercase tracking-wide text-right"
              scope="col"
            >
              Payment
            </TableHead>
            <TableHead className="px-4 text-[11px] font-semibold uppercase tracking-wide text-right"
              scope="col"
            >
              Total Amount
            </TableHead>
            <TableHead className="px-4 text-[11px] font-semibold uppercase tracking-wide text-right"
              scope="col"
            >
              Actions
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="text-sm">
          {paged.map(
            ({ booking, start, end }, index) => {
              const o = booking;
              const customer = o.customer || {};
              const staySummary = hasStayDetails(o)
                ? formatStaySummary(
                    stayDetailsFromOrder(o),
                    { includeTimes: true },
                  )
                : "";

              // Same columns/placeholders as the main
              // Orders / Bookings roster, populated from
              // this resource's booking rows.
              const recordId =
                o.bookingId || o.orderId || o.id || "";
              const itemCount = Array.isArray(o.items)
                ? o.items.reduce(
                    (sum, item) =>
                      sum + Number(item?.qty || 1),
                    0,
                  )
                : 0;

              const rowTime =
                o.scheduledAt || o.createdAt;
              const rowStageKey = stageKeyForStatus(
                stages,
                o.bookingStatus ||
                  o.orderStatus ||
                  o.status,
              );
              const rowStageIndex =
                bookingSteps.findIndex(
                  (step) => step.key === rowStageKey,
                );
              const rowIsCompleted =
                rowStageKey === "completed";
              const rowIsCancelled =
                rowStageKey === "cancelled";
              const rowIsOrphan =
                rowStageKey === "orphan";
              const rowTotal = Number(
                o.total ||
                  o.orderTotal ||
                  o.bookingPrice ||
                  0,
              );

              return (
                <TableRow
                  key={recordId || index}
                  onClick={() =>
                    o.orderId || o.id
                      ? openResourceBookingOrder({
                          orderId: o.orderId || o.id,
                        })
                      : undefined
                  }
                  className="group cursor-pointer transition-colors even:bg-muted/40 hover:bg-primary/5/40"
                >
                  <TableCell className="py-4 px-5">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-foreground">
                          {customer.name ||
                            "Unknown customer"}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {customer.phone || "No phone"}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                        <span className="font-mono text-muted-foreground font-semibold">
                          #
                          {String(recordId)
                            .slice(0, 8)
                            .toUpperCase()}
                        </span>
                        <span>•</span>
                        <span
                          className={`px-1.5 py-0.2 rounded text-[10px] font-medium border bg-info-surface text-primary border-info/30`}
                        >
                          {isSalon
                            ? "Appointment"
                            : "Booking"}
                        </span>
                      </div>
                    </div>
                  </TableCell>

                  <TableCell className="py-4 px-4">
                    <div className="w-48">
                      {bookingSteps.length > 0 ? (
                        <div
                          className="grid gap-1 mb-1"
                          style={{
                            gridTemplateColumns: `repeat(${bookingSteps.length}, minmax(0, 1fr))`,
                          }}
                        >
                          {bookingSteps.map(
                            (step, stepIndex) => {
                              const stepTheme =
                                STAGE_THEMES[
                                  step.key
                                ] ||
                                DEFAULT_STAGE_THEME;
                              const filled =
                                rowIsCompleted ||
                                (!rowIsCancelled &&
                                  !rowIsOrphan &&
                                  rowStageIndex >= 0 &&
                                  stepIndex <=
                                    rowStageIndex);

                              return (
                                <div
                                  key={step.key}
                                  className={`h-1.5 rounded-full ${filled ? stepTheme.dot : rowIsCancelled ? "bg-danger-surface" : "bg-muted"}`}
                                  title={step.label}
                                />
                              );
                            },
                          )}
                        </div>
                      ) : (
                        <div
                          className={`h-1.5 rounded-full mb-1 ${rowIsCompleted ? "bg-success-surface0" : rowIsCancelled ? "bg-danger" : "bg-muted"}`}
                        />
                      )}
                    </div>
                  </TableCell>

                  <TableCell className="py-4 px-4">
                    <div className="text-foreground font-semibold text-xs md:text-sm">
                      {rowTime
                        ? formatRowTime(rowTime)
                        : "-"}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {rowTime
                        ? formatRowDate(rowTime)
                        : "No date"}
                      {o.scheduledAt
                        ? ` · ${getDurationMinutes(o)}m`
                        : ""}
                      {o.checkOut
                        ? ` → ${formatCalendarDate(o.checkOut)}`
                        : ""}
                      {Number(o.nights) > 0
                        ? ` · ${o.nights} night${
                            Number(o.nights) === 1
                              ? ""
                              : "s"
                          }`
                        : ""}
                    </div>
                    {staySummary && (
                      <div
                        title={staySummary}
                        className="truncate text-[10px] text-muted-foreground"
                      >
                        {staySummary}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="py-4 px-3 text-center">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-muted text-xs font-semibold text-foreground">
                      {itemCount > 0 ? itemCount : 0}
                    </span>
                  </TableCell>
                  <TableCell className="py-4 px-3 text-right">
                    {(() => {
                      const ps = getPaymentState(o);
                      if (ps.key === "paid")
                        return (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-success-surface text-success border border-success/30">
                            Paid
                          </span>
                        );
                      if (ps.key === "refunded")
                        return (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-info-surface text-info border border-info/30">
                            {ps.label}
                          </span>
                        );
                      if (ps.key === "nothing")
                        return (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-muted text-muted-foreground border border-border">
                            Nothing to pay
                          </span>
                        );
                      if (ps.key === "partial")
                        return (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-warning-surface text-warning-foreground border border-warning/30">
                            Partial
                          </span>
                        );
                      if (ps.key === "cod")
                        return (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-muted text-foreground border border-border">
                            COD
                          </span>
                        );
                      if (
                        ps.key === "wallet" ||
                        ps.key === "membership"
                      )
                        return (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-info-surface text-info-foreground border border-info/30">
                            {ps.label}
                          </span>
                        );
                      return (
                        <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-danger-surface text-danger border border-danger/30">
                          Unpaid
                        </span>
                      );
                    })()}
                  </TableCell>
                  <TableCell className="py-4 px-5 text-right">
                    <span className="text-base font-bold text-foreground">
                      {inr(rowTotal)}
                    </span>
                  </TableCell>
                  <TableCell className="py-4 px-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      {(rowIsCompleted ||
                        (o.invoiceId &&
                          o.invoiceStatus ===
                            "issued")) && (
                        <button
                          type="button"
                          tabIndex={-1}
                          title="View invoice"
                          aria-label="View invoice"
                          onClick={(event) => {
                            event.stopPropagation();
                            openInvoice(o);
                          }}
                          className="p-1.5 rounded-lg border border-border bg-card text-muted-foreground transition hover:border-primary hover:text-primary"
                        >
                          <Receipt className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        tabIndex={-1}
                        className="p-1 rounded-lg transition bg-primary text-primary-foreground hover:bg-primary/90"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            },
          )}
        </TableBody>
      </Table>
    </div>
  );
}
