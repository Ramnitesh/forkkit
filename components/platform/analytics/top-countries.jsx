"use client";

import { Globe } from "lucide-react";

export default function TopCountries({ topCountries }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="font-bold text-slate-900 mb-1">
        Top countries
      </h3>

      <p className="mb-4 text-xs text-slate-400">
        Best-effort from each visitor's browser timezone
      </p>

      {topCountries.length === 0 ? (
        <p className="text-sm text-slate-400">No geo data yet.</p>
      ) : (
        <div className="space-y-2">
          {topCountries.slice(0, 8).map((item) => (
            <div
              key={item.country}
              className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-slate-50"
            >
              <Globe className="h-4 w-4 shrink-0 text-slate-400" />

              <span className="min-w-0 flex-1 truncate text-sm text-slate-700">
                {item.country}
              </span>

              <span className="shrink-0 text-sm font-semibold text-slate-800">
                {item.views.toLocaleString("en-IN")}
              </span>

              <span className="shrink-0 text-[11px] text-slate-400">
                {item.visitors} visitors
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
