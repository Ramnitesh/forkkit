"use client";

import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function StockFilterBar({
  inStockProducts,
  lowStockProducts,
  outOfStockProducts,
  setStockFilter,
  setBarcodeFilter,
  stockFilter,
  openBulkStock,
}) {
  return (
    <div className="mb-2 flex flex-nowrap items-center gap-2 sm:mb-3 sm:justify-between">
      <div className="flex min-w-0 flex-1 items-center overflow-x-auto rounded-lg border border-neutral-200 bg-neutral-100 p-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:overflow-visible">
        {[
          ["all", "All"],
          ["in", `In (${inStockProducts.length})`],
          ["low", `Low (${lowStockProducts.length})`],
          ["out", `Out (${outOfStockProducts.length})`],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setStockFilter(value);
              if (value === "all") setBarcodeFilter(false);
            }}
            className={`shrink-0 rounded-md px-2.5 py-1.5 text-[11px] transition-colors ${stockFilter === value ? "bg-white font-semibold text-neutral-800 shadow-sm" : "font-medium text-neutral-600 hover:text-neutral-900"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={openBulkStock}
        className="h-9 shrink-0 whitespace-nowrap border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
      >
        <RefreshCw className="mr-1.5 hidden h-[15px] w-[15px] text-neutral-500 sm:block" />
        Bulk Stock Update
      </Button>
    </div>
  );
}
