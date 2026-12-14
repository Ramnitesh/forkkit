"use client";

import { ArrowUpToLine } from "lucide-react";
import { RANGES } from "@/components/platform/analytics/constants";
import { downloadTrafficCsv } from "@/components/platform/analytics/csv";

export default function TabBar({
  setTab,
  tab,
  traffic,
  dateFrom,
  dateTo,
  selectQuickRange,
  days,
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => setTab("traffic")}
        className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${ tab === "traffic" ? "border-indigo-300 bg-indigo-50 text-indigo-700" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50" }`}
      >
        Traffic
      </button>

      <button
        type="button"
        onClick={() => setTab("tenants")}
        className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${ tab === "tenants" ? "border-indigo-300 bg-indigo-50 text-indigo-700" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50" }`}
      >
        Tenant activity
      </button>

      {tab === "traffic" && (
        <span className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => downloadTrafficCsv(traffic, dateFrom, dateTo)}
            disabled={!traffic}
            className="mr-2 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <ArrowUpToLine className="h-3.5 w-3.5" />
            Export CSV
          </button>
          {RANGES.map((range) => (
            <button
              key={range.days}
              type="button"
              onClick={() => selectQuickRange(range.days)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${ days === range.days ? "border-slate-900 bg-primary text-primary-foreground" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50" }`}
            >
              {range.label}
            </button>
          ))}
        </span>
      )}
    </div>
  );
}
