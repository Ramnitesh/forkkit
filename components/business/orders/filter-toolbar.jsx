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

export function FilterToolbar({
  searchInput,
  setSearchInput,
  debounceTimer,
  applyFiltersRef,
  applyFilters,
  filtersOpen,
  setFiltersOpen,
  setRangeDraft,
  dateFrom,
  dateTo,
  paymentFilter,
  searchTerm,
  dateCustomMode,
  activePreset,
  setDateCustomMode,
  setDatePreset,
  setPaymentFilter,
  rangeDraft,
  setDateRange,
  hasActiveFilters,
  clearFilters,
}) {
  return (
    <section>
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
          <Input
            value={searchInput}
            onChange={(e) => {
              const value = e.target.value;
              setSearchInput(value);

              if (debounceTimer.current) {
                clearTimeout(debounceTimer.current);
              }

              debounceTimer.current = setTimeout(() => {
                (applyFiltersRef.current || applyFilters)({
                  search: value.trim() || undefined,
                  page: undefined,
                });
              }, 300);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (debounceTimer.current) {
                  clearTimeout(debounceTimer.current);
                }
                (applyFiltersRef.current || applyFilters)({
                  search: e.currentTarget.value.trim() || undefined,
                  page: undefined,
                });
              }

              if (e.key === "Escape" && searchInput) {
                setSearchInput("");
                if (debounceTimer.current) {
                  clearTimeout(debounceTimer.current);
                }
                (applyFiltersRef.current || applyFilters)({
                  search: undefined,
                  page: undefined,
                });
              }
            }}
            placeholder="Search name, phone, order ID, or service..."
            aria-label="Search by customer name, phone, order ID, or service"
            autoComplete="off"
            className="h-10 w-full rounded-lg border border-border bg-muted/50 pl-10 pr-16 text-sm placeholder:text-muted-foreground/60 focus:border-info focus:outline-none focus:ring-2 focus:ring-info"
          />
          {searchInput ? (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                if (debounceTimer.current) {
                  clearTimeout(debounceTimer.current);
                }
                (applyFiltersRef.current || applyFilters)({
                  search: undefined,
                  page: undefined,
                });
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              Clear
            </button>
          ) : null}
        </div>

        <FilterButton
          open={filtersOpen}
          onOpenChange={(open) => {
            setFiltersOpen(open);

            if (open) {
              setRangeDraft({
                from: dateFrom ? new Date(dateFrom) : undefined,
                to: dateTo ? new Date(dateTo) : undefined,
              });
            }
          }}
          activeCount={
            [dateFrom || dateTo, paymentFilter, searchTerm].filter(
              Boolean,
            ).length
          }
          contentClassName="max-h-[80vh] space-y-3 overflow-y-auto p-3"
        >
          <DateRangeFilter
            variant="select"
            value={{ key: activePreset, from: dateFrom, to: dateTo }}
            onChange={({ key, from, to }) => (key === "custom" ? setDateRange(from, to) : setDatePreset(key))}
          />

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Payment
            </div>

            <Select
              value={paymentFilter || "all"}
              onValueChange={(value) =>
                setPaymentFilter(value === "all" ? null : value)
              }
            >
              <SelectTrigger
                className="h-10 w-full rounded-lg border-border bg-card text-sm"
                aria-label="Payment Status"
              >
                <SelectValue placeholder="All Payments" />
              </SelectTrigger>

              <SelectContent>
                <SelectItem value="all">All Payments</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="unpaid">Unpaid</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="outline"
              onClick={clearFilters}
              className="h-9 w-full rounded-lg text-sm border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            >
              Clear all filters
            </Button>
          )}
        </FilterButton>
      </div>

      {hasActiveFilters && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
          {searchTerm && (
            <span className="max-w-full truncate rounded-full bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">
              Search: {searchTerm}
            </span>
          )}
          {(dateFrom || dateTo) && (
            <span className="rounded-full bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">
              {DATE_PRESETS.find((p) => p.key === activePreset)?.label ||
                "Custom range"}
            </span>
          )}
          {paymentFilter && (
            <span className="rounded-full bg-muted px-2 py-1 text-[11px] font-medium capitalize text-muted-foreground">
              {paymentFilter}
            </span>
          )}
          <button
            type="button"
            onClick={clearFilters}
            className="ml-auto rounded-md border border-input bg-secondary px-2 py-1 text-[11px] font-semibold text-secondary-foreground hover:bg-secondary/80"
          >
            Clear
          </button>
        </div>
      )}
    </section>
  );
}
