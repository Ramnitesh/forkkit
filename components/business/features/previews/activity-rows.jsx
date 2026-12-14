"use client";

import { Sparkles } from "lucide-react";
import { ICONS } from "../icons";

export function ActivityRows({ detailsFeature, preview }) {
  return (
    <div className="mt-3 overflow-hidden rounded-lg border border-slate-100">
      <div className="flex items-center justify-between border-b bg-slate-50 px-3 py-2">
        <span className="text-xs font-bold text-slate-700">
          {detailsFeature.key === "teams"
            ? "Team members"
            : detailsFeature.key === "multiOutlet"
              ? "Your outlets"
              : detailsFeature.key === "customerLogin"
                ? "Sign in securely"
                : "Recent activity"}
        </span>
        <span className="text-[10px] font-medium text-slate-400">
          SAMPLE
        </span>
      </div>
      <div className="divide-y divide-slate-100">
        {preview.rows.map(
          ([title, detail, value, icon], index) => {
            const RowIcon = ICONS[icon] || Sparkles;

            return (
              <div
                key={title}
                className="flex items-center gap-3 px-3 py-3"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/5 text-primary">
                  <RowIcon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-800">
                    {title}
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-slate-500">
                    {detail}
                  </p>
                </div>
                <span className="shrink-0 rounded-md bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-600">
                  {value}
                </span>
              </div>
            );
          },
        )}
      </div>
    </div>
  );
}
