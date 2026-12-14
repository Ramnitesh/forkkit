"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Clock, CalendarClock, Receipt, Smartphone, Trash2 } from "lucide-react";
import { getUpiPaymentForOrder } from "@/lib/payments/payment-settings";
import { stageKeyForStatus } from "@/lib/orders/order-status-config";
import { Button } from "@/components/ui/button";
import { canAccess } from "@/lib/auth/permissions";
import { STAGE_THEMES, DEFAULT_STAGE_THEME, getPaymentState } from "./stage-theme";
import { formatRowTime, formatRowDate, inr } from "./format";
import { getDurationMinutes } from "./booking-time";

export function OrderTable({
  stageOrders,
  getRecordType,
  getTimeAgo,
  tenantInfo,
  stages,
  workflowStages,
  openOrder,
  isSalon,
  openInvoice,
  me,
  setConfirmDelete,
  onPay,
}) {
  return (
    <div className="hidden overflow-x-auto lg:block">
      <Table className="min-w-full">
        <TableHeader className="bg-muted">
          <TableRow>
            <TableHead className="px-4 text-[11px] font-semibold uppercase tracking-wide w-72" scope="col">
              Order / Customer Details
            </TableHead>
            <TableHead className="px-4 text-[11px] font-semibold uppercase tracking-wide w-56" scope="col">
              Lifecycle Progression
            </TableHead>
            <TableHead className="px-4 text-[11px] font-semibold uppercase tracking-wide" scope="col">
              Date &amp; Duration
            </TableHead>
            <TableHead className="px-4 text-[11px] font-semibold uppercase tracking-wide text-center" scope="col">
              Items
            </TableHead>
            <TableHead className="px-4 text-[11px] font-semibold uppercase tracking-wide text-right" scope="col">
              Payment
            </TableHead>
            <TableHead className="px-4 text-[11px] font-semibold uppercase tracking-wide text-right" scope="col">
              Total Amount
            </TableHead>
            <TableHead className="px-4 text-[11px] font-semibold uppercase tracking-wide text-right" scope="col">
              Actions
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="text-sm">
          {stageOrders.map((o) => {
            const type = getRecordType(o);
            const customer = o.customer || {};

            const itemCount = Array.isArray(o.items)
              ? o.items.reduce(
                  (sum, item) => sum + Number(item?.qty || 1),
                  0,
                )
              : 0;

            // Bookings show their slot; orders and services show
            // when the record was placed.
            const isBookingRow = type === "booking";
            const createdTimeAgo = getTimeAgo(o.createdAt);
            const scheduledTime = o.scheduledAt;

            const upiPayment = getUpiPaymentForOrder(tenantInfo, o);

            const rowStageKey = stageKeyForStatus(stages, o.status);
            const rowStageIndex = workflowStages.findIndex(
              (step) => step.key === rowStageKey,
            );
            const rowIsCompleted = rowStageKey === "completed";
            const rowIsCancelled = rowStageKey === "cancelled";
            const rowIsOrphan = rowStageKey === "orphan";
            return (
              <TableRow
                key={o.id}
                onClick={() => openOrder(o)}
                className="hover:bg-muted/80 transition-colors group cursor-pointer"
              >
                <TableCell className="py-4 px-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-foreground">
                        {customer.name || "Unknown customer"}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {customer.phone || "No phone"}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                      <span className="font-mono text-muted-foreground font-semibold">
                        #{String(o.id).slice(0, 8).toUpperCase()}
                      </span>
                      <span>•</span>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[10px] font-medium border ${type === "booking" ? "bg-info-surface text-primary border-info/30" : "bg-info-surface text-info-foreground border-info/30"}`}
                      >
                        {type === "booking"
                          ? isSalon
                            ? "Appointment"
                            : "Booking"
                          : isSalon
                            ? "Service Order"
                            : "Order"}
                      </span>
                    </div>
                  </div>
                </TableCell>

                <TableCell className="py-4 px-4">
                  <div className="w-48">
                    {workflowStages.length > 0 ? (
                      <div
                        className="grid gap-1 mb-1"
                        style={{
                          gridTemplateColumns: `repeat(${workflowStages.length}, minmax(0, 1fr))`,
                        }}
                      >
                        {workflowStages.map((step, index) => {
                          const stepTheme =
                            STAGE_THEMES[step.key] ||
                            DEFAULT_STAGE_THEME;
                          const filled =
                            rowIsCompleted ||
                            (!rowIsCancelled &&
                              !rowIsOrphan &&
                              rowStageIndex >= 0 &&
                              index <= rowStageIndex);

                          return (
                            <div
                              key={step.key}
                              className={`h-1.5 rounded-full ${filled ? stepTheme.dot : rowIsCancelled ? "bg-danger-surface" : "bg-muted"}`}
                              title={step.label}
                            />
                          );
                        })}
                      </div>
                    ) : (
                      <div
                        className={`h-1.5 rounded-full mb-1 ${rowIsCompleted ? "bg-success-surface0" : rowIsCancelled ? "bg-danger" : "bg-muted"}`}
                      />
                    )}
                  </div>
                </TableCell>

                <TableCell className="py-4 px-4">
                  {/* Created time - always shown */}
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span>{createdTimeAgo}</span>
                  </div>

                  {/* Scheduled time - additionally shown for bookings */}
                  {isBookingRow && scheduledTime && (
                    <div className="mt-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <CalendarClock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span>{formatRowTime(scheduledTime)}</span>
                      </div>

                      <div className="pl-5 text-[11px] text-muted-foreground">
                        {formatRowDate(scheduledTime)}
                        {" · "}
                        {getDurationMinutes(o)}m
                      </div>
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
                    if (ps.key === "wallet" || ps.key === "membership")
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
                  {o.paymentScreenshot ? (
                    <a
                      href={o.paymentScreenshot}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => event.stopPropagation()}
                      className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 hover:underline"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={o.paymentScreenshot}
                        alt=""
                        className="h-3.5 w-3.5 rounded object-cover"
                      />
                      Proof
                    </a>
                  ) : null}
                </TableCell>
                <TableCell className="py-4 px-5 text-right">
                  <span className="text-base font-bold text-foreground">
                    {inr(o.total)}
                  </span>
                </TableCell>
                <TableCell className="py-4 px-3 text-right">
                  <div className="inline-flex items-center justify-end gap-1">
                    {upiPayment && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 px-2 text-[11px]"
                        onClick={(event) => {
                          event.stopPropagation();
                          onPay(o);
                        }}
                      >
                        <Smartphone className="h-4 w-4" />
                        Pay Now
                      </Button>
                    )}
                    {(rowIsCompleted ||
                      (o.invoiceId &&
                        o.invoiceStatus === "issued")) && (
                      <button
                        type="button"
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
                    {canAccess(me?.permissions, "orders", "delete") && (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          setConfirmDelete({ open: true, order: o });
                        }}
                        className="p-1 rounded-lg transition bg-red-500 text-white hover:bg-red-600"
                        title="Delete record"
                        aria-label="Delete record"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                    <button className="p-1 rounded-lg transition bg-primary text-primary-foreground hover:bg-primary/90">
                      <svg
                        className="w-5 h-5"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          d="M9 5l7 7-7 7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                        ></path>
                      </svg>
                    </button>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
