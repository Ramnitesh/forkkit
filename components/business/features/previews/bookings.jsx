"use client";

import { CalendarClock } from "lucide-react";
import { ICONS } from "../icons";

export function BookingsPreview({ preview }) {
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-slate-100 bg-white">
      <div className="flex items-center justify-between border-b bg-slate-50 px-3 py-2.5">
        <span className="text-xs font-bold text-slate-800">
          Today&apos;s schedule
        </span>
        <span className="text-[10px] font-medium text-slate-500">
          3 sample bookings
        </span>
      </div>
      <div className="space-y-2 p-2.5 sm:p-3">
        {preview.rows.map(
          ([name, detail, status, icon], index) => {
            const SlotIcon = ICONS[icon] || CalendarClock;
            const slotColors = [
              "border-l-orange-400 bg-primary/5/70",
              "border-l-violet-400 bg-violet-50/70",
              "border-l-green-400 bg-green-50/70",
            ];

            return (
              <div
                key={name}
                className={`flex items-center gap-3 rounded-lg border-l-[3px] px-3 py-2.5 ${slotColors[index]}`}
              >
                <span className="w-14 shrink-0 text-[10px] font-bold text-slate-700">
                  {index === 0
                    ? "9:30 AM"
                    : index === 1
                      ? "11:00 AM"
                      : "1:30 PM"}
                </span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-600 shadow-sm">
                  <SlotIcon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-bold text-slate-800">
                    {name}
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] text-slate-500">
                    {detail}
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-white px-2 py-1 text-[9px] font-semibold text-slate-600">
                  {status}
                </span>
              </div>
            );
          },
        )}
      </div>
    </div>
  );
}
