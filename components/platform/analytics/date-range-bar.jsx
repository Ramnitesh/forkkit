"use client";

import { dateInputValue, dayCount } from "@/components/platform/analytics/format";

export default function DateRangeBar({
  draftFrom,
  draftTo,
  setDraftFrom,
  setDraftTo,
  applyDateRange,
  dateFrom,
  dateTo,
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3">
      <label className="grid gap-1 text-xs font-medium text-slate-500">
        From
        <input
          type="date"
          value={draftFrom}
          max={draftTo || undefined}
          onChange={(event) => setDraftFrom(event.target.value)}
          className="h-9 rounded-lg border border-slate-200 px-2 text-sm text-slate-800"
        />
      </label>
      <label className="grid gap-1 text-xs font-medium text-slate-500">
        Through
        <input
          type="date"
          value={draftTo}
          min={draftFrom || undefined}
          max={dateInputValue(new Date())}
          onChange={(event) => setDraftTo(event.target.value)}
          className="h-9 rounded-lg border border-slate-200 px-2 text-sm text-slate-800"
        />
      </label>
      <button
        type="button"
        onClick={applyDateRange}
        disabled={
          !dayCount(draftFrom, draftTo) || dayCount(draftFrom, draftTo) > 366
        }
        className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Apply dates
      </button>
      <span className="text-xs text-slate-400">
        Showing {dateFrom} through {dateTo}
      </span>
    </div>
  );
}
