"use client";

import { ChevronRight } from "lucide-react";
import { hasStayDetails, formatStaySummary, stayDetailsFromOrder } from "@/lib/bookings/stay-details";
import { getPaymentState, PAYMENT_STATE_STYLES } from "./stage-theme";
import { inr, formatRowTime, formatRowDate, formatCalendarDate } from "./format";
import { getDurationMinutes } from "./booking-time";

export function BookingCards({ paged, openResourceBookingOrder, isSalon }) {
  return (
    <div className="divide-y divide-border lg:hidden">
      {paged.map(({ booking: o }, index) => {
        const customer = o.customer || {};
        const staySummary = hasStayDetails(o)
          ? formatStaySummary(stayDetailsFromOrder(o), {
              includeTimes: true,
            })
          : "";
        const recordId =
          o.bookingId || o.orderId || o.id || "";
        const rowTime = o.scheduledAt || o.createdAt;

        const rowTotal = Number(
          o.total ||
            o.orderTotal ||
            o.bookingPrice ||
            0,
        );
        const payment = getPaymentState(o);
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

        return (
          <button
            key={recordId || index}
            type="button"
            onClick={() =>
              o.orderId || o.id
                ? openResourceBookingOrder({
                    orderId: o.orderId || o.id,
                  })
                : undefined
            }
            className="flex w-full items-center gap-2 p-4 text-left transition hover:bg-primary/5/40"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-foreground">
                      {customer.name ||
                        "Unknown customer"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {customer.phone || "No phone"}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                    <span className="font-mono font-semibold text-muted-foreground">
                      #
                      {String(recordId)
                        .slice(0, 8)
                        .toUpperCase()}
                    </span>
                    <span>•</span>
                    <span className="rounded border border-info/30 bg-info-surface px-1.5 py-0.5 text-[10px] font-medium text-primary">
                      {isSalon
                        ? "Appointment"
                        : "Booking"}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-start gap-2">
                  <div className="flex flex-col items-end gap-1">
                    <span className="text-sm font-bold text-foreground">
                      {inr(rowTotal)}
                    </span>
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${PAYMENT_STATE_STYLES[payment.key] || PAYMENT_STATE_STYLES.unpaid}`}
                    >
                      {paymentLabel}
                    </span>
                    {o.paymentScreenshot ? (
                      <a
                        href={o.paymentScreenshot}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(event) =>
                          event.stopPropagation()
                        }
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 hover:underline"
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
                  </div>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2">
                <div className="rounded-lg border border-border bg-muted/70 px-2.5 py-2">
                  <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/60">
                    Schedule
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-foreground">
                    {rowTime
                      ? formatRowTime(rowTime)
                      : "-"}
                    {rowTime
                      ? ` · ${formatRowDate(rowTime)}`
                      : ""}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {o.scheduledAt
                      ? `${getDurationMinutes(o)}m`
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
                  </p>
                  {staySummary && (
                    <p
                      title={staySummary}
                      className="truncate text-[10px] text-muted-foreground"
                    >
                      {staySummary}
                    </p>
                  )}
                </div>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        );
      })}
    </div>
  );
}
