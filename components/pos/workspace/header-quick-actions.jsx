"use client";

import { ReceiptText, Printer, StickyNote } from "lucide-react";
import { Button } from "@/components/ui/button";

export function HeaderQuickActions({
  posConfig,
  handleKot,
  quickActionsDisabled,
  handlePrintBill,
  handleHold,
}) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      {posConfig?.showKot !== false && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-7 gap-1 rounded-lg px-1.5 text-[10px] font-semibold disabled:opacity-50"
          onClick={handleKot}
          disabled={quickActionsDisabled}
          title="Send to kitchen (F7)"
        >
          <ReceiptText className="h-3.5 w-3.5 shrink-0" />
          <span>KOT</span>
        </Button>
      )}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="h-7 gap-1 rounded-lg px-1.5 text-[10px] font-semibold disabled:opacity-50"
        onClick={handlePrintBill}
        disabled={quickActionsDisabled}
        title="Print bill / invoice (F8)"
      >
        <Printer className="h-3.5 w-3.5 shrink-0" />
        <span>Bill</span>
      </Button>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="h-7 gap-1 rounded-lg px-1.5 text-[10px] font-semibold disabled:opacity-50"
        onClick={handleHold}
        disabled={quickActionsDisabled}
        title="Hold order (F9)"
      >
        <StickyNote className="h-3.5 w-3.5 shrink-0" />
        <span>Hold</span>
      </Button>
    </div>
  );
}
