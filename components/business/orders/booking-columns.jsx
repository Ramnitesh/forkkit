"use client";

/* The bookings list's columns and phone card, for the shared DataList. Shares its parts with the orders list. */

import { Receipt } from "lucide-react";
import { hasStayDetails, formatStaySummary, stayDetailsFromOrder } from "@/lib/bookings/stay-details";
import { stageKeyForStatus } from "@/lib/orders/order-status-config";
import { formatCalendarDate, formatRowDate, formatRowTime, inr } from "./format";
import { getDurationMinutes } from "./booking-time";
import { Lifecycle, PaymentPill, ProofLink, TypeTag, itemCountOf } from "./order-columns";

export const bookingKey = (o, index) => String(o.bookingId || o.orderId || o.id || index);
const statusOf = (o) => o.bookingStatus || o.orderStatus || o.status;
const totalOf = (o) => Number(o.total || o.orderTotal || o.bookingPrice || 0);
const idOf = (o) => `#${String(o.bookingId || o.orderId || o.id || "").slice(0, 8).toUpperCase()}`;
const stayOf = (o) => (hasStayDetails(o) ? formatStaySummary(stayDetailsFromOrder(o), { includeTimes: true }) : "");

function When({ o, compact = false }) {
  const time = o.scheduledAt || o.createdAt;
  const nights = Number(o.nights);
  const detail = [
    o.scheduledAt ? `${getDurationMinutes(o)}m` : "",
    o.checkOut ? `→ ${formatCalendarDate(o.checkOut)}` : "",
    nights > 0 ? `${nights} night${nights === 1 ? "" : "s"}` : "",
  ].filter(Boolean);
  const stay = stayOf(o);
  return (
    <div>
      <div className={`font-semibold text-foreground ${compact ? "text-xs" : "text-xs md:text-sm"}`}>
        {time ? formatRowTime(time) : "-"}
        {compact && time ? ` · ${formatRowDate(time)}` : ""}
      </div>
      <div className="text-xs text-muted-foreground">
        {!compact && (time ? formatRowDate(time) : "No date")}
        {!compact && detail.length ? " · " : ""}
        {detail.join(" ")}
      </div>
      {stay && (
        <div title={stay} className="truncate text-[10px] text-muted-foreground">
          {stay}
        </div>
      )}
    </div>
  );
}

/* ctx: { stages, bookingSteps, isSalon } */
export function bookingColumns({ stages, bookingSteps, isSalon }) {
  return [
    {
      key: "booking",
      header: "Order / Customer Details",
      cell: (o) => (
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-foreground">{o.customer?.name || "Unknown customer"}</span>
            <span className="text-xs text-muted-foreground">{o.customer?.phone || "No phone"}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            <span className="font-mono font-semibold">{idOf(o)}</span>
            <span>•</span>
            <TypeTag type="booking" isSalon={isSalon} />
          </div>
        </div>
      ),
    },
    { key: "lifecycle", header: "Lifecycle Progression", cell: (o) => <Lifecycle status={statusOf(o)} stages={stages} workflowStages={bookingSteps} /> },
    { key: "schedule", header: "Schedule & Duration", cell: (o) => <When o={o} /> },
    {
      key: "items",
      header: "Items",
      className: "text-center",
      cell: (o) => (
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-muted text-xs font-semibold text-foreground">{itemCountOf(o)}</span>
      ),
    },
    { key: "payment", header: "Payment", className: "text-right", cell: (o) => <PaymentPill order={o} /> },
    { key: "total", header: "Total Amount", className: "text-right", cell: (o) => <span className="text-base font-bold text-foreground">{inr(totalOf(o))}</span> },
    { key: "actions", header: "Actions", className: "text-right" },
  ];
}

/* The compact row on a narrow list. */
export function BookingCard({ booking: o, isSalon }) {
  return (
    <div className="min-w-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-sm font-bold text-foreground">{o.customer?.name || "Unknown customer"}</span>
            <span className="text-xs text-muted-foreground">{o.customer?.phone || "No phone"}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
            <span className="font-mono font-semibold">{idOf(o)}</span>
            <span>•</span>
            <TypeTag type="booking" isSalon={isSalon} />
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="text-sm font-bold text-foreground">{inr(totalOf(o))}</span>
          <PaymentPill order={o} small />
          <ProofLink order={o} />
        </div>
      </div>
      <div className="mt-3 rounded-lg border border-border bg-muted/70 px-2.5 py-2">
        <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/60">Schedule</p>
        <When o={o} compact />
      </div>
    </div>
  );
}

export function bookingRowActions({ booking: o, stages, openInvoice }) {
  const completed = stageKeyForStatus(stages, statusOf(o)) === "completed";
  return [(completed || (o.invoiceId && o.invoiceStatus === "issued")) && { label: "View invoice", icon: Receipt, onSelect: () => openInvoice(o) }];
}
