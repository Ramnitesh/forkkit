"use client";

import { useState } from "react";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { FilterButton } from "@/components/common/filter-button";
import SelectField from "@/components/common/select-field";

/*
 * The "Filters" button and its dropdowns. Each filter is
 * { id, label, value, onChange, options }, where "" means "all".
 */
export default function FilterPanel({ filters, onClear, canClear }) {
  const [open, setOpen] = useState(false);
  const activeCount = filters.filter((filter) => filter.value !== "").length;

  return (
    <FilterButton open={open} onOpenChange={setOpen} activeCount={activeCount}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">Filters</p>
        {(canClear ?? activeCount > 0) && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            <X className="h-3 w-3" />
            Clear
          </button>
        )}
      </div>

      <div className="mt-3 space-y-3">
        {filters.map((filter) => (
          <SelectField
            key={filter.id}
            label={filter.label}
            ariaLabel={`Filter by ${filter.label.toLowerCase()}`}
            value={filter.value}
            onChange={filter.onChange}
            options={filter.options}
          />
        ))}
      </div>

      <Button type="button" className="mt-4 h-10 w-full" onClick={() => setOpen(false)}>
        Done
      </Button>
    </FilterButton>
  );
}
