"use client";

import {
  ArrowLeft,
  CalendarClock,
  Expand,
  History,
  PauseCircle,
  Plus,
  ReceiptText,
  Shrink,
  Store,
} from "lucide-react";

import { Button } from "@/components/ui/button";

const formatScheduledAt = (value) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const time = date.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  return sameDay
    ? `Today ${time}`
    : `${date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
      })} ${time}`;
};

export default function PosHeader({
  orderId,
  status,
  statusMode,
  statusConfig,
  onStatusClick,
  staffControl,
  heldCount = 0,
  fullscreen = false,
  activityEnabled = false,
  scheduledAt = "",
  onOpenInvoice = null,
  onExit,
  onNewOrder,
  onHeldOrders,
  onActivity,
  onToggleFullscreen,
}) {
  const shortOrderId = orderId
    ? String(orderId).slice(0, 8).toUpperCase()
    : null;

  const currentStatus =
    status && typeof statusConfig?.[status] === "object"
      ? statusConfig[status]?.label || status
      : status;

  const isCompleted =
    String(status || "")
      .trim()
      .toLowerCase() === "completed";
  const scheduleLabel = scheduledAt ? formatScheduledAt(scheduledAt) : "";

  return (
    <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-3 py-2 sm:px-4">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-9 w-9 shrink-0 rounded-xl text-slate-600"
        onClick={onExit}
        aria-label="Back to orders"
      >
        <ArrowLeft className="h-5 w-5" />
      </Button>

      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
          <Store className="h-5 w-5" />
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
              {shortOrderId ? `#${shortOrderId}` : "New Order"}
            </h1>

            <span className="hidden rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-700 sm:inline-flex">
              POS
            </span>
          </div>

          {status ? (
            <button
              type="button"
              onClick={onStatusClick}
              className="mt-1 inline-flex items-center rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-orange-700 transition-colors hover:border-orange-300 hover:bg-orange-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-1"
              aria-label={`Current order status: ${currentStatus}. Click to change status`}
              title="Click to change order status"
            >
              {currentStatus}
            </button>
          ) : (
            <p className="mt-1 text-[11px] text-slate-500">New Order</p>
          )}
        </div>
      </div>

      <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
        {staffControl && (
          <div className="flex items-center">{staffControl}</div>
        )}

        <div className="mr-1 hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 sm:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Online
        </div>

        {activityEnabled && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 rounded-xl"
            onClick={onActivity}
            aria-label="Order activity history"
            title="Order activity history"
          >
            <History className="h-4 w-4" />
            <span className="hidden sm:inline">Activity</span>
          </Button>
        )}

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 gap-1.5 rounded-xl"
          onClick={onHeldOrders}
        >
          <PauseCircle className="h-4 w-4" />
          <span className="hidden sm:inline">Held</span>
          {heldCount > 0 && (
            <span className="rounded-full bg-orange-500 px-1.5 text-[10px] font-bold text-white">
              {heldCount}
            </span>
          )}
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 gap-1.5 rounded-xl"
          onClick={onNewOrder}
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">New</span>
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="hidden h-9 w-9 rounded-xl text-slate-500 sm:inline-flex"
          onClick={onToggleFullscreen}
          aria-label="Toggle fullscreen"
        >
          {fullscreen ? (
            <Shrink className="h-4 w-4" />
          ) : (
            <Expand className="h-4 w-4" />
          )}
        </Button>

        {scheduleLabel && (
          <div className="hidden items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 lg:flex">
            <CalendarClock className="h-3.5 w-3.5 text-orange-500" />
            {scheduleLabel}
          </div>
        )}

        {isCompleted && onOpenInvoice && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 rounded-xl border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
            onClick={onOpenInvoice}
            title="Open invoice"
          >
            <ReceiptText className="h-4 w-4" />
            <span className="hidden sm:inline">Invoice</span>
          </Button>
        )}
      </div>
    </header>
  );
}
