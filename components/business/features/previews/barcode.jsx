"use client";

import { Check } from "lucide-react";

export function BarcodePreview() {
  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-100 p-3 sm:p-5">
      <div className="mx-auto max-w-sm rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400">
              Sample product label
            </p>
            <p className="mt-1 text-sm font-bold text-slate-900">
              Linen summer shirt
            </p>
            <p className="mt-1 text-[10px] text-slate-500">
              SKU DEMO-001
            </p>
          </div>
          <span className="rounded-md bg-primary/5 px-2 py-1 text-xs font-bold text-primary">
            ₹1,299
          </span>
        </div>
        <div
          aria-label="Sample barcode"
          className="mt-4 h-14 rounded-sm"
          style={{
            backgroundImage:
              "repeating-linear-gradient(90deg, #1e293b 0 2px, transparent 2px 4px, #1e293b 4px 5px, transparent 5px 8px, #1e293b 8px 11px, transparent 11px 13px, #1e293b 13px 14px, transparent 14px 18px)",
          }}
        />
        <p className="mt-2 text-center font-mono text-[10px] tracking-[0.35em] text-slate-500">
          890 1200 0012
        </p>
      </div>
      <div className="mx-auto mt-3 flex max-w-sm items-center justify-between rounded-lg bg-white px-3 py-2 text-[10px] text-slate-600 shadow-sm">
        <span className="flex items-center gap-1.5">
          <Check className="h-3.5 w-3.5 text-green-600" />
          Label ready to print
        </span>
        <span className="font-semibold">40 × 40 mm</span>
      </div>
    </div>
  );
}
