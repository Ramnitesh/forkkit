"use client";

import { Package } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import OrderItemOptions from "@/components/business/orders/OrderItemOptions";
import { inr } from "@/components/pos/shared/pos-utils";

/* Larger view of one line, opened from its picture or name. */
export default function ItemPreviewDialog({ item, messageLabel = "Message", onClose }) {
  const imageUrl =
    typeof item?.image === "string"
      ? item.image
      : item?.image?.url || item?.image?.src || item?.image?.imageUrl || "";
  const qty = Number(item?.qty || 0);
  const unitPrice = Number(item?.unitPrice || 0);
  const lineTotal = unitPrice * qty;

  return (
    <Dialog open={Boolean(item)} onOpenChange={(open) => !open && onClose?.()}>
      <DialogContent className="max-w-md overflow-hidden p-0">
        {imageUrl ? (
          <div className="bg-muted">
            <img
              src={imageUrl}
              alt={item?.name || "Product"}
              className="max-h-[340px] w-full object-contain"
            />
          </div>
        ) : (
          <div className="flex h-48 items-center justify-center bg-muted text-muted-foreground/40">
            <Package className="h-10 w-10" />
          </div>
        )}

        <div className="space-y-3 px-5 pb-5">
          <DialogHeader className="space-y-1 text-left">
            <DialogTitle className="pr-8 text-base leading-tight">
              {item?.name || "Item"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {qty} × {inr(unitPrice)}
              {qty > 0 ? ` · ${inr(lineTotal)}` : ""}
            </DialogDescription>
          </DialogHeader>

          <OrderItemOptions
            item={item || {}}
            messageLabel={messageLabel}
            includePrices
            includeNotes
            className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2"
          />

          {!item?.variantLabel &&
          !(Array.isArray(item?.addons) && item.addons.length) &&
          !item?.cakeMessage &&
          !item?.notes ? (
            <p className="text-xs text-muted-foreground">No extra item details.</p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
