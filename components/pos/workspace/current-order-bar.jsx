"use client";

import { ReceiptText } from "lucide-react";
import { inr } from "@/components/pos/shared/pos-utils";

export function CurrentOrderBar({ setMobilePane, cartItemCount, pricing }) {
  return (
    <button
      type="button"
      onClick={() => setMobilePane("cart")}
      className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between border-t border-primary/10 bg-primary/5/80 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 text-left shadow-none backdrop-blur lg:hidden"
    >
      <span>
        <span className="block text-[9px] font-bold uppercase tracking-widest text-primary">
          Current order
        </span>
        <span className="block text-xs font-bold text-foreground">
          {cartItemCount} items · {inr(pricing.subtotal)} + GST
        </span>
      </span>
      <span className="flex items-center gap-1 text-xs font-bold text-primary">
        View bill
        <ReceiptText className="h-3.5 w-3.5" />
      </span>
    </button>
  );
}
