"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
    <div className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-3">
      <label className="grid gap-1 text-xs font-medium text-muted-foreground">
        From
        <Input
          type="date"
          value={draftFrom}
          max={draftTo || undefined}
          onChange={(event) => setDraftFrom(event.target.value)}
          className="h-9 w-40"
        />
      </label>
      <label className="grid gap-1 text-xs font-medium text-muted-foreground">
        Through
        <Input
          type="date"
          value={draftTo}
          min={draftFrom || undefined}
          max={dateInputValue(new Date())}
          onChange={(event) => setDraftTo(event.target.value)}
          className="h-9 w-40"
        />
      </label>
      <Button
        type="button"
        onClick={applyDateRange}
        disabled={
          !dayCount(draftFrom, draftTo) || dayCount(draftFrom, draftTo) > 366
        }
      >
        Apply dates
      </Button>
      <span className="text-xs text-muted-foreground">
        Showing {dateFrom} through {dateTo}
      </span>
    </div>
  );
}
