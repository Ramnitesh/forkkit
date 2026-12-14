"use client";

import {
  ArrowLeft,
  ChevronDown,
  History,
  Loader2,
  ReceiptText,
  RotateCcw,
  Save,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  canonicalStatusKey,
  getStatusLabel,
  kindForMode,
} from "@/lib/orders/order-status-config";
import {
  FALLBACK_STYLE,
  STATUS_STYLES,
} from "@/components/business/orders/OrderStatusBadge";

export default function PosHeader({
  orderId,
  status,
  statusMode,
  statusConfig,
  onStatusClick,
  statusDisabled = false,
  staffControl,
  activityEnabled = false,
  invoiceAvailable = false,
  onOpenInvoice = null,
  saving = false,
  hasUnsavedChanges = false,
  saveDisabled = false,
  saveDisabledTitle = "This order cannot be saved",
  quickActions = null,
  onSave = null,
  onResetUnsaved = null,
  onClear = null,
  clearDisabled = false,
  onExit,
  onActivity,
}) {
  const shortOrderId = orderId
    ? String(orderId).slice(0, 8).toUpperCase()
    : null;

  const currentStatus =
    getStatusLabel(statusConfig, kindForMode(statusMode), status) || status;

  const normalizedStatus =
    canonicalStatusKey(status) ||
    String(status || "")
      .trim()
      .toLowerCase();
  const isCompleted = normalizedStatus === "completed";
  const canSave = Boolean(
    onSave && !saving && hasUnsavedChanges && !saveDisabled,
  );
  const isCancelled = normalizedStatus === "cancelled";
  const showPendingArrow = Boolean(status) && !isCompleted && !isCancelled;
  const statusStyle = STATUS_STYLES[normalizedStatus] || FALLBACK_STYLE;

  /*
   * The register is its own scroll box on phones, so a sticky in-flow header
   * stays visible without covering the catalog/cart. Fixed positioning made
   * the header overlap the top of the content.
   */
  return (
    <header className="sticky top-0 z-20 flex shrink-0 flex-col gap-1 border-b border-border bg-card px-2 py-1.5 sm:flex-row sm:items-center sm:gap-2 sm:px-4 sm:py-1.5 lg:static lg:z-auto">
      <div className="flex min-w-0 items-center gap-1.5 pr-20 sm:flex-1 sm:gap-2 sm:pr-0">
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className="h-8 w-8 shrink-0 rounded-lg"
          onClick={onExit}
          aria-label="Back to orders"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>

        <div className="flex min-w-0 shrink items-center gap-1.5 sm:gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-[13px] font-bold text-foreground sm:text-base">
                {shortOrderId ? `#${shortOrderId}` : "New Order"}
              </h1>

              {hasUnsavedChanges && (
                onResetUnsaved ? (
                  <button
                    type="button"
                    onClick={onResetUnsaved}
                    className="hidden rounded-full bg-warning-surface px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-warning-foreground transition hover:bg-warning/15 sm:inline-flex"
                    title="Discard unsaved changes"
                  >
                    Unsaved
                  </button>
                ) : (
                  <span className="hidden rounded-full bg-warning-surface px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-warning-foreground sm:inline-flex">
                    Unsaved
                  </span>
                )
              )}

              {status ? (
                <button
                  type="button"
                  onClick={onStatusClick}
                  disabled={statusDisabled}
                  className={cn(
                    "inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[9px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 disabled:cursor-default",
                    statusStyle,
                  )}
                  aria-label={
                    statusDisabled
                      ? `Current order status: ${currentStatus}`
                      : `Current order status: ${currentStatus}. Click to change status`
                  }
                  title={
                    statusDisabled
                      ? "Order status is read-only"
                      : "Click to change order status"
                  }
                >
                  {currentStatus}
                  {showPendingArrow && !statusDisabled ? (
                    <ChevronDown
                      className="ml-0.5 h-3 w-3 text-muted-foreground/40"
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              ) : (
                <span className="inline-flex shrink-0 items-center rounded-full border border-warning/20 bg-warning-surface px-1.5 py-0.5 text-[9px] font-semibold text-warning-foreground">
                  New
                  <ChevronDown
                    className="ml-0.5 h-3 w-3 text-muted-foreground/40"
                    aria-hidden="true"
                  />
                </span>
              )}

              {staffControl && (
                <div className="ml-0.5 flex shrink-0 items-center">
                  {staffControl}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="flex w-full min-w-0 items-center gap-1 overflow-x-auto pr-32 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden sm:ml-auto sm:w-auto sm:flex-1 sm:justify-end sm:overflow-visible sm:pr-0">
        {quickActions && (
          <div className="flex shrink-0 items-center gap-1">{quickActions}</div>
        )}

        <div className="mr-0.5 hidden items-center rounded-full border border-success/20 bg-success-surface px-2 py-0.5 text-[9px] font-semibold text-success sm:flex">
          Online
        </div>

        {activityEnabled && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-7 shrink-0 gap-1 rounded-lg px-1.5 text-[10px]"
            onClick={onActivity}
            aria-label="Order activity history"
            title="Order activity history"
          >
            <History className="h-3.5 w-3.5" />
            <span>Activity</span>
          </Button>
        )}

        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-7 shrink-0 gap-1 rounded-lg px-1.5 text-[10px] disabled:opacity-50"
          onClick={onClear}
          disabled={!onClear || clearDisabled}
          aria-label="Clear bill"
          title="Remove every item from this bill"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Clear</span>
        </Button>

        {(isCompleted || invoiceAvailable) && onOpenInvoice && (
          <Button
            type="button"
            variant="primary"
            size="sm"
            className="h-7 shrink-0 gap-1 rounded-lg px-1.5 text-[10px]"
            onClick={onOpenInvoice}
            title="Open invoice"
          >
            <ReceiptText className="h-3.5 w-3.5" />
            <span>Invoice</span>
          </Button>
        )}
      </div>

      {/*
       * Save stays pinned to the right on phones and sits last in the
       * desktop header, so it never disappears with the scrolling actions.
       * Clear lives with Activity in the actions row above.
       */}
      <div className="absolute right-2 top-1.5 z-10 flex shrink-0 items-center gap-1 sm:static sm:right-auto sm:top-auto sm:ml-2">
        <Button
          type="button"
          variant={canSave ? "primary" : "secondary"}
          size="sm"
          className="h-7 gap-1 rounded-lg px-1.5 text-[10px] disabled:opacity-50"
          onClick={onSave}
          disabled={!canSave}
          aria-label="Save order changes"
          title={
            saveDisabled
              ? saveDisabledTitle
              : hasUnsavedChanges
                ? "Save customer, address, schedule, notes and status note"
                : "No unsaved changes"
          }
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Save className="h-3.5 w-3.5" />
          )}
          <span>{saving ? "Saving" : "Save"}</span>
        </Button>
      </div>
    </header>
  );
}
