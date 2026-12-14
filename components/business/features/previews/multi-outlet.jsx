"use client";

import { Store, MapPin, Settings2 } from "lucide-react";

export function MultiOutletPreview({ preview }) {
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b bg-slate-50 px-3 py-2.5">
        <span>
          <span className="block text-xs font-bold text-slate-800">
            Your outlets
          </span>
          <span className="mt-0.5 block text-[9px] text-slate-500">
            All locations managed in one account
          </span>
        </span>
        <span className="rounded-md bg-primary px-2 py-1.5 text-[9px] font-semibold text-white">
          + Add outlet
        </span>
      </div>
      <div className="p-2.5">
        {preview.rows.map(
          ([name, detail, status], index) => (
            <div
              key={name}
              className="flex items-center gap-2.5 border-b border-slate-100 px-1.5 py-3 last:border-0"
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${index === 0 ? "bg-primary/5 text-primary" : "bg-slate-100 text-slate-500"}`}
              >
                <Store className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-bold text-slate-800">
                    {name}
                  </span>
                  {index === 0 && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[8px] font-semibold text-slate-500">
                      MAIN
                    </span>
                  )}
                </span>
                <span className="mt-1 flex items-center gap-1 truncate text-[9px] text-slate-500">
                  <MapPin className="h-3 w-3 shrink-0" />
                  {detail}
                </span>
              </span>
              <span
                className={`rounded-md px-2 py-1 text-[9px] font-semibold ${status === "Open" ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-600"}`}
              >
                {status}
              </span>
              <Settings2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            </div>
          ),
        )}
      </div>
      <div className="flex items-center justify-between bg-slate-50 px-3 py-2 text-[9px] text-slate-500">
        <span>Branches stay connected to one business</span>
        <span className="font-semibold text-primary">
          3 locations
        </span>
      </div>
    </div>
  );
}
