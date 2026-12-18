"use client";

import { LayoutGrid, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

/* What the register offers once the bill is collected. */
export default function PaidActions({
  onSendInvoice,
  onOpenProducts,
  busy,
  charging,
  chargeButton,
}) {
  return (
    <>
      <div className="sticky bottom-0 z-10 -mx-3 mt-1 space-y-1 border-t border-border bg-card px-3 pb-1 pt-1.5 shadow-none sm:static sm:mx-0 sm:mt-0 sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
        <Button
          type="button"
          className="h-9 w-full rounded-xl bg-whatsapp text-xs font-bold text-whatsapp-foreground hover:bg-whatsapp/90 disabled:opacity-50"
          onClick={onSendInvoice}
          disabled={!onSendInvoice}
        >
          <MessageCircle className="mr-1.5 h-4 w-4" />
          Send Invoice
        </Button>

        <div className="flex items-stretch gap-2">
          <button
            type="button"
            onClick={onOpenProducts}
            disabled={busy || charging || !onOpenProducts}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-input bg-secondary text-secondary-foreground transition hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50 lg:hidden"
            aria-label="Menu"
            title="Menu"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1">{chargeButton}</div>
        </div>
      </div>
    </>
  );
}
