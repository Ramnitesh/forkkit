"use client";

import { ChevronRight, CalendarClock, Receipt, Trash2 } from "lucide-react";
import { stageKeyForStatus } from "@/lib/orders/order-status-config";
import { getUpiPaymentForOrder } from "@/lib/payments/payment-settings";
import UpiPayButton from "@/components/payment/upi-pay-button";
import { canAccess } from "@/lib/auth/permissions";
import { Button } from "@/components/ui/button";
import { getPaymentState, PAYMENT_STATE_STYLES } from "./stage-theme";
import { inr, formatRowTime, formatRowDate } from "./format";

export function OrderCards({
  stageOrders,
  getRecordType,
  stages,
  tenantInfo,
  getTimeAgo,
  openOrder,
  isSalon,
  openInvoice,
  me,
  setConfirmDelete,
}) {
  return (
    <div className="divide-y divide-border lg:hidden">
      {stageOrders.map((o) => {
        const type = getRecordType(o);
        const customer = o.customer || {};
        const isBookingRow = type === "booking";

        const rowStageKey = stageKeyForStatus(stages, o.status);

        const itemCount = Array.isArray(o.items)
          ? o.items.reduce(
              (sum, item) => sum + Number(item?.qty || 1),
              0,
            )
          : 0;

        const payment = getPaymentState(o);
        const upiPayment = getUpiPaymentForOrder(tenantInfo, o);

        const paymentLabel =
          payment.key === "paid"
            ? "Paid"
            : payment.key === "refunded"
              ? payment.label
              : payment.key === "nothing"
                ? "Nothing to pay"
                : payment.key === "partial"
                  ? "Partial"
                  : payment.key === "cod"
                    ? "COD"
                    : payment.key === "wallet" ||
                        payment.key === "membership"
                      ? payment.label
                      : "Unpaid";

        const createdTimeAgo = getTimeAgo(o.createdAt);
        const scheduledTime = o.scheduledAt;

        return (
          <div
            key={o.id}
            role="button"
            tabIndex={0}
            onClick={() => openOrder(o)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openOrder(o);
              }
            }}
            className="w-full px-3 py-2.5 text-left transition hover:bg-muted/50"
          >
            {/* ROW 1: Customer + created time | Total + payment + chevron */}
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-[13px] font-bold text-foreground">
                    {customer.name || "Unknown customer"}
                  </span>

                  <span className="shrink-0 text-[10px] text-muted-foreground">
                    · {createdTimeAgo}
                  </span>

                  {o.paymentScreenshot && (
                    <a
                      href={o.paymentScreenshot}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => event.stopPropagation()}
                      title="View payment proof"
                      className="shrink-0 text-emerald-600"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={o.paymentScreenshot}
                        alt="Payment proof"
                        className="h-4 w-4 rounded object-cover"
                      />
                    </a>
                  )}
                </div>

                <span className="block truncate text-[11px] text-muted-foreground">
                  {customer.phone || "No phone"}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <div className="flex flex-col items-end gap-0.5">
                  <span className="text-[13px] font-bold text-foreground">
                    {inr(o.total)}
                  </span>

                  <span
                    className={`inline-flex rounded-full border px-1.5 py-0.5 text-[9px] font-semibold leading-none ${
                      PAYMENT_STATE_STYLES[payment.key] ||
                      PAYMENT_STATE_STYLES.unpaid
                    }`}
                  >
                    {paymentLabel}
                  </span>
                </div>

                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </div>
            </div>

            {/* ROW 2: Order ID + type + schedule + items + actions */}
            <div className="mt-2 flex items-center gap-1.5">
              <span className="shrink-0 font-mono text-[10px] font-semibold text-muted-foreground">
                #{String(o.id).slice(0, 8).toUpperCase()}
              </span>

              <span
                className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-medium leading-none ${
                  type === "booking"
                    ? "border-info/30 bg-info-surface text-primary"
                    : "border-info/30 bg-info-surface text-info-foreground"
                }`}
              >
                {type === "booking"
                  ? isSalon
                    ? "Appointment"
                    : "Booking"
                  : isSalon
                    ? "Service Order"
                    : "Order"}
              </span>

              {/* Scheduled time ONLY for bookings */}
              {isBookingRow && scheduledTime && (
                <span
                  className="inline-flex min-w-0 items-center gap-1 text-[10px] text-muted-foreground"
                  title={`Scheduled: ${formatRowTime(scheduledTime)} · ${formatRowDate(scheduledTime)}`}
                >
                  <CalendarClock className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    {formatRowTime(scheduledTime)} ·{" "}
                    {formatRowDate(scheduledTime)}
                  </span>
                </span>
              )}

              <span className="shrink-0 text-[10px] text-muted-foreground">
                · {itemCount} {itemCount === 1 ? "item" : "items"}
              </span>

              <div className="ml-auto flex shrink-0 items-center">
                {upiPayment && (
                  <div onClick={(event) => event.stopPropagation()}>
                    <UpiPayButton
                      payment={upiPayment}
                      size="sm"
                      className="mr-1 h-6 px-1.5 text-[10px]"
                    />
                  </div>
                )}

                {(rowStageKey === "completed" ||
                  (o.invoiceId && o.invoiceStatus === "issued")) && (
                  <button
                    type="button"
                    title="View invoice"
                    onClick={(event) => {
                      event.stopPropagation();
                      openInvoice(o);
                    }}
                    className="mr-1 inline-flex h-6 items-center gap-1 rounded-md border border-border bg-card px-1.5 text-[10px] font-semibold text-muted-foreground hover:text-primary"
                  >
                    <Receipt className="h-3 w-3" />
                  </button>
                )}

                {canAccess(me?.permissions, "orders", "delete") && (
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Delete record"
                    aria-label="Delete record"
                    onClick={(event) => {
                      event.stopPropagation();
                      setConfirmDelete({ open: true, order: o });
                    }}
                    className="h-6 w-6 rounded-md border border-border bg-card p-1 text-muted-foreground hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
