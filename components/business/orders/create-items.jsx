"use client";

import { X, Plus } from "lucide-react";
import { formatOrderItemOptions } from "@/lib/catalog/product-options";
import { resolveProductMessage } from "@/lib/messaging/product-message";
import { Button } from "@/components/ui/button";
import { inr } from "./format";

export function CreateItems({
  createForm,
  tenantInfo,
  removeCreateItem,
  setPickerTarget,
  setPickerOpen,
  recordCaps,
}) {
  return (
    <div>
      <div className="mb-2 text-xs font-medium text-muted-foreground">
        Items
      </div>

      <div className="space-y-2">
        {createForm.items.length === 0 && (
          <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
            No items yet. Use "Add item" to search the catalog.
          </div>
        )}

        {createForm.items.map((item, index) => {
          const lineTotal =
            (Number(item.unitPrice) || 0) * (Number(item.qty) || 1);

          /*
           * The same qualifiers as the stored order - variant, add-ons,
           * message and note - folded under the name so the item stays
           * one row while still saying exactly what was chosen.
           */
          const itemMeta = formatOrderItemOptions(item, {
            messageLabel: resolveProductMessage(tenantInfo || {}).label,
            includePrices: true,
            includeNotes: false,
          }).join(" · ");

          return (
            <div
              key={index}
              className="flex items-center gap-1.5 rounded-md border px-1.5 py-1"
            >
              {createForm.items.length > 1 && (
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-muted text-[10px] font-semibold tabular-nums text-muted-foreground">
                  {index + 1}
                </span>
              )}

              <div className="min-w-0 flex-1">
                {/*
                    Read-only, same as the order lines. The picker is
                    the only way an item gets here, so the name is the
                    catalogue's - the same name the price beside it was
                    read from. Retyping it would let the order
                    disagree with the product it was sold as, and the
                    error would only surface from the customer.
                */}
                <div
                  className="truncate text-xs font-semibold"
                  title={String(item.name || "")}
                >
                  {String(item.name || "").trim() || "Untitled item"}
                </div>

                {itemMeta && (
                  <div
                    className="truncate text-[10px] text-muted-foreground"
                    title={itemMeta}
                  >
                    {itemMeta}
                  </div>
                )}
              </div>

              {/*
                  Read-only, same as the order lines. The unit price is
                  the catalogue's and the quantity was set in the
                  picker - so this row reports what was added rather
                  than offering a second, conflicting way to change
                  it.
              */}
              <div className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
                <span className="w-14 text-right">
                  {inr(item.unitPrice ?? 0)}
                </span>

                <span className="text-[10px]">×</span>

                <span className="w-8 text-center">{item.qty || 1}</span>

                <span className="text-[10px]">=</span>

                <span className="w-16 text-right text-sm font-semibold text-foreground">
                  {inr(lineTotal)}
                </span>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => removeCreateItem(index)}
                aria-label={`Remove ${String(item.name || "item")}`}
                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          );
        })}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-2 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
        onClick={() => {
          setPickerTarget("create");
          setPickerOpen(true);
        }}
      >
        <Plus className="mr-2 h-4 w-4" />
        Add {recordCaps.isService ? "service" : "product"}
      </Button>
    </div>
  );
}
