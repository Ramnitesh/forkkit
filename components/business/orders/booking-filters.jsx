"use client";

import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { FilterButton } from "@/components/common/filter-button";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import DateRangeFilter from "@/components/common/date-range-filter";
import { DATE_PRESETS } from "./date-range";

export function BookingFilters({
  resourceSearch,
  setResourceSearch,
  setResourcePage,
  resourceBookingFiltersOpen,
  setResourceBookingFiltersOpen,
  resourceHasActiveFilters,
  resourceDateCustomMode,
  resourceDateRange,
  setResourceDateCustomMode,
  setResourceRangeDraft,
  setResourceDatePreset,
  resourcePay,
  setResourcePayFilter,
  resourceRangeDraft,
  setResourceCustomRange,
  clearResourceFilters,
}) {
  return (
    <section>
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
          <Input
            value={resourceSearch}
            onChange={(e) => {
              setResourceSearch(e.target.value);
              setResourcePage(1);
            }}
            placeholder="Search name, phone, or booking ID..."
            aria-label="Search bookings for this resource"
            className="h-10 w-full rounded-lg border border-border bg-card pl-10 pr-4 text-sm placeholder:text-muted-foreground/60 focus:border-primary/30 focus:outline-none focus:ring-2 focus:ring-warning/40"
          />
        </div>

        <FilterButton
          open={resourceBookingFiltersOpen}
          onOpenChange={setResourceBookingFiltersOpen}
          activeCount={resourceHasActiveFilters ? 1 : 0}
          contentClassName="max-h-[80vh] space-y-3 overflow-y-auto p-3"
        >
          <DateRangeFilter
            variant="select"
            value={{ key: resourceDateRange?.key || "all", from: resourceDateRange?.from, to: resourceDateRange?.to }}
            onChange={({ key, from, to }) => (key === "custom" ? setResourceCustomRange(from, to) : setResourceDatePreset(key))}
          />

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Payment
            </div>

            <Select
              value={resourcePay}
              onValueChange={setResourcePayFilter}
            >
              <SelectTrigger
                className="h-9 w-full rounded-lg border-border bg-card text-xs"
                aria-label="Payment filter"
              >
                <SelectValue placeholder="All Payments" />
              </SelectTrigger>

              <SelectContent>
                <SelectItem value="all">
                  All Payments
                </SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="unpaid">Unpaid</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {resourceHasActiveFilters && (
            <Button
              type="button"
              variant="outline"
              onClick={clearResourceFilters}
              className="h-9 w-full rounded-lg text-sm border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            >
              Clear all filters
            </Button>
          )}
        </FilterButton>
      </div>

      {resourceHasActiveFilters && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
          {resourceSearch && (
            <span className="max-w-full truncate rounded-full bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">
              Search: {resourceSearch}
            </span>
          )}
          {resourceDateRange?.key &&
            resourceDateRange.key !== "all" && (
              <span className="rounded-full bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">
                {DATE_PRESETS.find(
                  (p) => p.key === resourceDateRange.key,
                )?.label || "Custom range"}
              </span>
            )}
          {resourcePay !== "all" && (
            <span className="rounded-full bg-muted px-2 py-1 text-[11px] font-medium capitalize text-muted-foreground">
              {resourcePay}
            </span>
          )}
          <button
            type="button"
            onClick={clearResourceFilters}
            className="ml-auto rounded-md border border-input bg-secondary px-2 py-1 text-[11px] font-semibold text-secondary-foreground hover:bg-secondary/80"
          >
            Clear
          </button>
        </div>
      )}
    </section>
  );
}
