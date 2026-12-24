"use client";

import { LayoutGrid, Minimize2, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { resolveProductMessage } from "@/lib/messaging/product-message";
import { modeLabel } from "./cart-helpers";
import CartLine from "./cart-line";
import AttachedResources from "./attached-resources";
import ItemPreviewDialog from "./item-preview-dialog";

/* The bill on its own, covering the whole screen. */
export default function FullScreenCart({
  tenant,
  cart,
  attached,
  mode,
  linePayments,
  previewItem,
  setPreviewItem,
  setItemsFullScreen,
  onOpenProducts,
  controlsDisabled,
  onQtyChange,
  onAddLine,
  onRemove,
  onNotes,
  onSaveNotes,
  staffList,
  staffNames,
  defaultStaffId,
}) {
  return (
    <aside className="fixed inset-0 z-50 flex min-h-0 flex-col overflow-hidden bg-card">
      <div className="shrink-0 border-b border-border bg-card px-3 py-3 sm:px-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/5 text-primary">
              <ReceiptText className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight text-foreground">
                Current order
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {cart.reduce((sum, item) => sum + Number(item.qty || 0), 0)}{" "}
                items{mode ? ` · ${modeLabel(mode)}` : ""}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-8 gap-1 rounded-lg px-2.5 text-[10px]"
              onClick={() => setItemsFullScreen(false)}
              aria-label="Exit full screen"
              title="Exit full screen"
            >
              <Minimize2 className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-8 gap-1 rounded-lg px-2.5 text-[10px] lg:hidden"
              onClick={onOpenProducts}
              disabled={controlsDisabled || !onOpenProducts}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Add item
            </Button>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-4">
        <AttachedResources resources={attached} onRemove={onRemove} disabled={controlsDisabled} />
        {cart.length === 0 ? (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center px-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 text-slate-300">
              <ReceiptText className="h-6 w-6" />
            </div>
            <p className="mt-2 text-xs font-semibold text-muted-foreground">
              Bill is empty
            </p>
            <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground/60">
              Tap Add item to start a bill.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {cart.map((item, index) => (
              <CartLine
                key={`${item.lineId}-${index}`}
                item={item}
                messageLabel={resolveProductMessage(tenant || {}).label}
                onQtyChange={onQtyChange}
                onAddLine={onAddLine}
                onRemove={onRemove}
                onNotes={onNotes}
                onSaveNotes={onSaveNotes}
                staffList={staffList}
                staffNames={staffNames}
                defaultStaffId={defaultStaffId}
                onPreview={setPreviewItem}
                disabled={controlsDisabled}
                payment={linePayments ? linePayments.get(item.lineId) : null}
              />
            ))}
          </div>
        )}
      </div>

      <ItemPreviewDialog
        item={previewItem}
        messageLabel={resolveProductMessage(tenant || {}).label}
        onClose={() => setPreviewItem(null)}
      />
    </aside>
  );
}
