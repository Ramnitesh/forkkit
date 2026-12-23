"use client";

import { Button } from "@/components/ui/button";
import { Plus, Minus } from "lucide-react";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";

/* Add button, or the quantity stepper once the item is in the cart. */
export default function ProductAction({
  product,
  tenant,
  cartCount,
  items,
  quickAdd,
  removeItem,
  updateQty,
}) {
  if (cartCount > 0) {
    return (
      <div
        className="flex h-8 shrink-0 overflow-hidden rounded-lg border"
        style={{
          borderColor: getReadableTextColor(tenant.primaryColor, "#ffffff"),
        }}
      >
        <button
          type="button"
          onClick={() => {
            const item = items.find(
              (i) => i.productId === product.id && !i.variantLabel,
            );

            if (!item) return;

            if (item.qty > 1) {
              updateQty(item.lineId, item.qty - 1);
            } else {
              removeItem(item.lineId);
            }
          }}
          className="flex w-8 items-center justify-center hover:bg-slate-100"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <span className="flex min-w-8 items-center justify-center text-xs font-bold">
          {cartCount}
        </span>

        <button
          type="button"
          onClick={() => quickAdd(product)}
          className="flex w-8 items-center justify-center text-white"
          style={{
            backgroundColor: tenant.primaryColor,
            color: getReadableColor(tenant.primaryColor),
          }}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <Button
      size="sm"
      className="h-8 shrink-0 gap-0 rounded-lg px-3 text-[11px] font-bold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
      onClick={() => quickAdd(product)}
      style={{
        backgroundColor: tenant.primaryColor,
        color: getReadableColor(tenant.primaryColor || "#111827"),
      }}
    >
      <Plus className="mr-1 h-3.5 w-3.5" />
      Add
    </Button>
  );
}
