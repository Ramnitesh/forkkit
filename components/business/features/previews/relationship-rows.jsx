"use client";

import { Gift } from "lucide-react";
import { ICONS } from "../icons";

export function RelationshipRows({ preview }) {
  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-3">
      {preview.rows.map(
        ([title, detail, value, icon], index) => {
          const StepIcon = ICONS[icon] || Gift;
          const stepColors = [
            "bg-primary/5 text-primary",
            "bg-violet-50 text-violet-600",
            "bg-green-50 text-green-600",
          ];

          return (
            <div
              key={title}
              className="relative rounded-xl border border-slate-100 bg-white p-3 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-slate-50 to-white text-slate-700 shadow-sm">
                  <StepIcon className="h-4 w-4" />
                </span>
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold ${stepColors[index]}`}
                >
                  {index + 1}
                </span>
              </div>
              <p className="mt-3 text-xs font-bold text-slate-800">
                {title}
              </p>
              <p className="mt-1 min-h-8 text-[10px] leading-4 text-slate-500">
                {detail}
              </p>
              <p className="mt-2 inline-flex rounded-full bg-slate-50 px-2 py-1 text-[9px] font-semibold text-slate-700">
                {value}
              </p>
            </div>
          );
        },
      )}
    </div>
  );
}
