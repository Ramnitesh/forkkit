"use client";

import { ReceiptText, Check } from "lucide-react";

export function InvoicesPreview() {
  return (
    <div className="mt-3 rounded-xl bg-slate-100 p-3 sm:p-5">
      <div className="mx-auto max-w-sm rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-dashed pb-3">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-widest text-primary">
              Sample business
            </p>
            <p className="mt-1 text-sm font-bold text-slate-900">
              Tax invoice
            </p>
          </div>
          <ReceiptText className="h-7 w-7 text-primary" />
        </div>
        <div className="flex justify-between py-3 text-[10px]">
          <span className="text-slate-500">Invoice</span>
          <span className="font-semibold text-slate-800">
            INV-DEMO-001
          </span>
        </div>
        <div className="space-y-2 border-y border-slate-100 py-3 text-[10px]">
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">
              Linen summer shirt × 1
            </span>
            <span className="font-medium">₹1,299</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">Delivery</span>
            <span className="font-medium">₹49</span>
          </div>
        </div>
        <div className="flex items-center justify-between pt-3">
          <span className="text-xs font-bold text-slate-800">
            Total paid
          </span>
          <span className="text-base font-extrabold text-slate-900">
            ₹1,348
          </span>
        </div>
        <div className="mt-3 flex items-center justify-center gap-2 rounded-lg bg-green-50 py-2 text-[10px] font-semibold text-green-700">
          <Check className="h-3.5 w-3.5" />
          Ready to share by WhatsApp or email
        </div>
      </div>
    </div>
  );
}
