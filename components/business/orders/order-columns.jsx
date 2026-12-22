"use client";

/* The orders list's columns and phone card, for the shared DataList. */

import { CalendarClock, Clock } from "lucide-react";
import { stageKeyForStatus } from "@/lib/orders/order-status-config";
import { STAGE_THEMES, DEFAULT_STAGE_THEME, getPaymentState, PAYMENT_STATE_STYLES } from "./stage-theme";
import { formatRowDate, formatRowTime, inr } from "./format";
import { getDurationMinutes } from "./booking-time";
import PaymentBreakdown from "./payment-breakdown";

const PAYMENT_LABELS = { paid: "Paid", nothing: "Nothing to pay", partial: "Partial", cod: "COD" };

export const itemCountOf = (order) =>
  Array.isArray(order.items) ? order.items.reduce((sum, item) => sum + Number(item?.qty || 1), 0) : 0;

function paymentLabel(payment) {
  /* A bill on the customer's account says so ("Outstanding", "Part paid"). */
  if (payment.tone) return payment.label;
  if (PAYMENT_LABELS[payment.key]) return PAYMENT_LABELS[payment.key];
  return ["refunded", "wallet", "membership"].includes(payment.key) ? payment.label : "Unpaid";
}

export function PaymentPill({ order, small = false }) {
  const payment = getPaymentState(order);
  return (
    <span
      className={`inline-flex rounded-full border font-semibold leading-none ${small ? "px-1.5 py-0.5 text-[9px]" : "px-2.5 py-0.5 text-xs"} ${
        PAYMENT_STATE_STYLES[payment.tone || payment.key] || PAYMENT_STATE_STYLES.unpaid
      }`}
    >
      {paymentLabel(payment)}
    </span>
  );
}

export function ProofLink({ order, small = false }) {
  if (!order.paymentScreenshot) return null;
  return (
    <a
      href={order.paymentScreenshot}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      title="View payment proof"
      className="inline-flex shrink-0 items-center gap-1 text-emerald-700 hover:underline"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={order.paymentScreenshot} alt="Payment proof" className={small ? "h-4 w-4 rounded object-cover" : "h-3.5 w-3.5 rounded object-cover"} />
      {!small && <span className="text-[9px] font-semibold">Proof</span>}
    </a>
  );
}

export function TypeTag({ type, isSalon }) {
  const label = type === "booking" ? (isSalon ? "Appointment" : "Booking") : isSalon ? "Service Order" : "Order";
  return (
    <span
      className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium leading-none ${
        type === "booking" ? "border-info/30 bg-info-surface text-primary" : "border-info/30 bg-info-surface text-info-foreground"
      }`}
    >
      {label}
    </span>
  );
}

export const shortId = (order) => `#${String(order.id).slice(0, 8).toUpperCase()}`;

export function Lifecycle({ status, stages, workflowStages }) {
  const stageKey = stageKeyForStatus(stages, status);
  const index = workflowStages.findIndex((step) => step.key === stageKey);
  const completed = stageKey === "completed";
  const cancelled = stageKey === "cancelled";
  const orphan = stageKey === "orphan";

  if (!workflowStages.length) {
    return <div className={`h-1.5 w-48 rounded-full ${completed ? "bg-success" : cancelled ? "bg-danger" : "bg-muted"}`} />;
  }
  return (
    <div className="grid w-48 gap-1" style={{ gridTemplateColumns: `repeat(${workflowStages.length}, minmax(0, 1fr))` }}>
      {workflowStages.map((step, i) => {
        const theme = STAGE_THEMES[step.key] || DEFAULT_STAGE_THEME;
        const filled = completed || (!cancelled && !orphan && index >= 0 && i <= index);
        return <div key={step.key} className={`h-1.5 rounded-full ${filled ? theme.dot : cancelled ? "bg-danger-surface" : "bg-muted"}`} title={step.label} />;
      })}
    </div>
  );
}

/* ctx: { getRecordType, getTimeAgo, stages, workflowStages, isSalon } */
export function orderColumns(ctx) {
  const { getRecordType, getTimeAgo, stages, workflowStages, isSalon } = ctx;
  return [
    {
      key: "order",
      header: "Order / Customer Details",
      cell: (o) => (
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-foreground">{o.customer?.name || "Unknown customer"}</span>
            <span className="text-xs text-muted-foreground">{o.customer?.phone || "No phone"}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            <span className="font-mono font-semibold">{shortId(o)}</span>
            <span>•</span>
            <TypeTag type={getRecordType(o)} isSalon={isSalon} />
          </div>
        </div>
      ),
    },
    { key: "lifecycle", header: "Lifecycle Progression", cell: (o) => <Lifecycle status={o.status} stages={stages} workflowStages={workflowStages} /> },
    {
      key: "date",
      header: "Date & Duration",
      cell: (o) => (
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            {getTimeAgo(o.createdAt)}
          </div>
          {getRecordType(o) === "booking" && o.scheduledAt && (
            <div className="mt-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <CalendarClock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                {formatRowTime(o.scheduledAt)}
              </div>
              <div className="pl-5 text-[11px] text-muted-foreground">
                {formatRowDate(o.scheduledAt)} · {getDurationMinutes(o)}m
              </div>
            </div>
          )}
        </div>
      ),
    },
    {
      key: "items",
      header: "Items",
      className: "text-center",
      cell: (o) => (
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-muted text-xs font-semibold text-foreground">{itemCountOf(o)}</span>
      ),
    },
    {
      key: "payment",
      header: "Payment",
      className: "text-right",
      cell: (o) => (
        <div className="flex flex-col items-end gap-1">
          <PaymentPill order={o} />
          <PaymentBreakdown order={o} />
          <ProofLink order={o} />
        </div>
      ),
    },
    { key: "total", header: "Total Amount", className: "text-right", cell: (o) => <span className="text-base font-bold text-foreground">{inr(o.total)}</span> },
    { key: "actions", header: "Actions", className: "text-right" },
  ];
}

/* The compact row on a narrow list. */
export function OrderCard({ order: o, ctx }) {
  const { getRecordType, getTimeAgo, isSalon } = ctx;
  const type = getRecordType(o);
  const count = itemCountOf(o);
  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-[13px] font-bold text-foreground">{o.customer?.name || "Unknown customer"}</span>
            <span className="shrink-0 text-[10px] text-muted-foreground">· {getTimeAgo(o.createdAt)}</span>
            <ProofLink order={o} small />
          </div>
          <span className="block truncate text-[11px] text-muted-foreground">{o.customer?.phone || "No phone"}</span>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-0.5">
          <span className="text-[13px] font-bold text-foreground">{inr(o.total)}</span>
          <PaymentPill order={o} small />
          <span className="text-right">
            <PaymentBreakdown order={o} />
          </span>
        </div>
      </div>
      <div className="mt-2 flex items-center gap-1.5">
        <span className="shrink-0 font-mono text-[10px] font-semibold text-muted-foreground">{shortId(o)}</span>
        <TypeTag type={type} isSalon={isSalon} />
        {type === "booking" && o.scheduledAt && (
          <span className="inline-flex min-w-0 items-center gap-1 text-[10px] text-muted-foreground" title={`Scheduled: ${formatRowTime(o.scheduledAt)} · ${formatRowDate(o.scheduledAt)}`}>
            <CalendarClock className="h-3 w-3 shrink-0" />
            <span className="truncate">
              {formatRowTime(o.scheduledAt)} · {formatRowDate(o.scheduledAt)}
            </span>
          </span>
        )}
        <span className="shrink-0 text-[10px] text-muted-foreground">
          · {count} {count === 1 ? "item" : "items"}
        </span>
      </div>
    </div>
  );
}
