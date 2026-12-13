"use client";

import { ReceiptText } from "lucide-react";
import { inr } from "@/components/pos/shared/pos-utils";

export function PaidBillBar({ paidBill, pricing, setSuccess, tenant, setSuccessOpen, setMobilePane }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-success/20 bg-success-surface px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 shadow-none lg:hidden">
      <span className="min-w-0">
        <span className="block text-[9px] font-bold uppercase tracking-widest text-success">
          Payment charged
        </span>
        <span className="block truncate text-xs font-bold text-foreground">
          {inr(paidBill?.total ?? pricing.total)}
        </span>
      </span>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          title="Open payment details"
          onClick={() => {
            if (!paidBill) return;

            setSuccess({
              ...paidBill,
              tenantSlug: paidBill?.tenantSlug || tenant?.slug || null,
            });
            setSuccessOpen(true);
          }}
          className="flex items-center gap-1 rounded-xl border border-primary/20 bg-primary/10 px-2.5 py-2 text-[11px] font-bold text-primary hover:bg-primary/15"
        >
          <ReceiptText className="h-3.5 w-3.5" />
          Bill
        </button>
        <button
          type="button"
          title="View itemized bill"
          onClick={() => setMobilePane("cart")}
          className="flex items-center gap-1 rounded-xl bg-primary px-2.5 py-2 text-[11px] font-bold text-primary-foreground shadow-sm hover:opacity-90"
        >
          View bill
          <ReceiptText className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
