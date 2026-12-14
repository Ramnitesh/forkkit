"use client";

import { Package } from "lucide-react";
import { ICONS } from "../icons";

export function InventoryPreview({ preview }) {
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-slate-100 bg-white">
      <div className="flex items-center justify-between border-b bg-slate-50 px-3 py-2.5">
        <span className="text-xs font-bold text-slate-800">
          Stock health
        </span>
        <span className="flex items-center text-[10px] font-semibold text-primary">
          6 need attention
        </span>
      </div>
      <div className="space-y-3 p-3">
        {preview.rows.map(
          ([name, detail, value, icon], index) => {
            const StockIcon = ICONS[icon] || Package;
            const barColors = [
              "bg-green-500",
              "bg-primary/50",
              "bg-sky-500",
            ];
            const widths = ["w-3/4", "w-1/4", "w-1/2"];

            return (
              <div key={name}>
                <div className="flex items-center gap-2">
                  <StockIcon className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-800">
                    {name}
                  </span>
                  <span
                    className={`text-[10px] font-bold ${index === 1 ? "text-primary" : "text-slate-600"}`}
                  >
                    {value}
                  </span>
                </div>
                <div className="ml-6 mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${barColors[index]} ${widths[index]}`}
                  />
                </div>
                <p className="ml-6 mt-1 text-[9px] text-slate-500">
                  {detail}
                </p>
              </div>
            );
          },
        )}
      </div>
    </div>
  );
}
