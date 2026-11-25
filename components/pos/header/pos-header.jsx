"use client";

import {
  ArrowLeft,
  ChevronRight,
  Expand,
  History,
  Loader2,
  PauseCircle,
  Plus,
  ReceiptText,
  Save,
  Shrink,
  Store,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { canonicalStatusKey } from "@/lib/order-status-config";
import {
  FALLBACK_STYLE,
  STATUS_STYLES,
} from "@/components/business/OrderStatusBadge";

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
  invoiceAvailable = false,
  onOpenInvoice = null,
  saving = false,
  hasUnsavedChanges = false,
  saveDisabled = false,
  saveDisabledTitle = "This order cannot be saved",
  onSave = null,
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

  const normalizedStatus = canonicalStatusKey(status) || String(status || "").trim().toLowerCase();
  const isCompleted = normalizedStatus === "completed";
  const isCancelled = normalizedStatus === "cancelled";
  const showPendingArrow = Boolean(status) && !isCompleted && !isCancelled;
  const statusStyle = STATUS_STYLES[normalizedStatus] || FALLBACK_STYLE;

  return (
    <header className="flex flex-col gap-1 border-b border-slate-200 bg-white px-2 py-1.5 sm:flex-row sm:items-center sm:gap-2 sm:px-4 sm:py-1.5">
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0 rounded-lg border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          onClick={onExit}
          aria-label="Back to orders"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>

        <div className="flex min-w-0 shrink items-center gap-1.5 sm:gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Store className="h-4 w-4" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-[13px] font-bold text-slate-900 sm:text-base">
                {shortOrderId ? `#${shortOrderId}` : "New Order"}
              </h1>

              <span className="hidden rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary sm:inline-flex">
                POS
              </span>

              {hasUnsavedChanges && (
                <span className="hidden rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-700 sm:inline-flex">
                  Unsaved
                </span>
              )}

              {status ? (
                <button
                  type="button"
                  onClick={onStatusClick}
                  className={cn(
                    "inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[9px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1",
                    statusStyle
                  )}
                  aria-label={`Current order status: ${currentStatus}. Click to change status`}
                  title="Click to change order status"
                >
                  {currentStatus}
                  {showPendingArrow ? (
                    <ChevronRight className="ml-0.5 h-3 w-3 text-[#B23D3444]" aria-hidden="true" />
                  ) : null}
                </button>
              ) : (
                <span className="inline-flex shrink-0 items-center rounded-full border border-amber-200 bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800">
                  New
                  <ChevronRight className="ml-0.5 h-3 w-3 text-[#B23D3444]" aria-hidden="true" />
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="flex w-full min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden sm:ml-auto sm:w-auto sm:flex-1 sm:justify-end sm:overflow-visible">
        {staffControl && <div className="flex shrink-0 items-center">{staffControl}</div>}

        <div className="mr-0.5 hidden items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[9px] font-semibold text-emerald-700 sm:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Online
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 shrink-0 gap-1 rounded-lg px-1.5 text-[10px] border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80 disabled:opacity-50"
          onClick={onSave}
          disabled={!onSave || saving || !hasUnsavedChanges || saveDisabled}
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
          {hasUnsavedChanges && !saving && (
            <span
              className="h-1.5 w-1.5 rounded-full bg-primary"
              aria-hidden="true"
            />
          )}
        </Button>

        {activityEnabled && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 shrink-0 gap-1 rounded-lg px-1.5 text-[10px] border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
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
          variant="outline"
          size="sm"
          className="h-7 shrink-0 gap-1 rounded-lg px-1.5 text-[10px] border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          onClick={onHeldOrders}
          title="Held orders"
        >
          <PauseCircle className="h-3.5 w-3.5" />
          <span>Held</span>
          {heldCount > 0 && (
            <span className="rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
              {heldCount}
            </span>
          )}
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 shrink-0 gap-1 rounded-lg px-1.5 text-[10px] border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          onClick={onNewOrder}
          title="New order"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New</span>
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="hidden h-7 w-7 shrink-0 rounded-lg border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80 sm:inline-flex"
          onClick={onToggleFullscreen}
          aria-label="Toggle fullscreen"
        >
          {fullscreen ? (
            <Shrink className="h-3.5 w-3.5" />
          ) : (
            <Expand className="h-3.5 w-3.5" />
          )}
        </Button>

        {(isCompleted || invoiceAvailable) && onOpenInvoice && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 shrink-0 gap-1 rounded-lg px-1.5 text-[10px] bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={onOpenInvoice}
            title="Open invoice"
          >
            <ReceiptText className="h-3.5 w-3.5" />
            <span>Invoice</span>
          </Button>
        )}
      </div>
    </header>
  );
}
