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
import { RESOURCE_TYPE_META } from "./resource-state";

export function ResourceFilters({
  resourceQuery,
  setResourceQuery,
  resourceFiltersOpen,
  setResourceFiltersOpen,
  resourceFloorFilter,
  resourceTypeFilter,
  resourceStatusFilter,
  resourceSort,
  setResourceFloorFilter,
  floors,
  setResourceTypeFilter,
  resourceTypes,
  setResourceStatusFilter,
  resourceList,
  statusCounts,
  setResourceSort,
}) {
  const chips = [
    ["all", "All", resourceList.length],
    ["available", "Available", statusCounts.available],
    ["in-use", "In use", statusCounts["in-use"]],
    ["vacated", "Vacated", statusCounts.vacated],
  ];
  const hasExtraFilters = floors.length > 1 || resourceTypes.length > 1;

  return (
    <div className="space-y-2.5">
    <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
        <Input
          value={resourceQuery}
          onChange={(event) => setResourceQuery(event.target.value)}
          placeholder="Search resources"
          aria-label="Search resources"
          className="h-9 w-full rounded-lg border-border bg-muted pl-8 text-xs"
        />
      </div>

      {hasExtraFilters && (
      <FilterButton
        open={resourceFiltersOpen}
        onOpenChange={setResourceFiltersOpen}
        activeCount={
          [
            resourceFloorFilter !== "all",
            resourceTypeFilter !== "all",
          ].filter(Boolean).length
        }
        contentClassName="space-y-3 p-3"
      >
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Floor
          </div>
          <Select
            value={resourceFloorFilter}
            onValueChange={setResourceFloorFilter}
          >
            <SelectTrigger className="h-9 w-full rounded-lg border-border bg-card text-xs">
              <SelectValue placeholder="All floors" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All floors</SelectItem>
              {floors.map((floor) => (
                <SelectItem key={floor} value={floor}>
                  {floor}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Type
          </div>
          <Select
            value={resourceTypeFilter}
            onValueChange={setResourceTypeFilter}
          >
            <SelectTrigger className="h-9 w-full rounded-lg border-border bg-card text-xs">
              <SelectValue placeholder="All types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All resources</SelectItem>
              {resourceTypes.map((type) => (
                <SelectItem key={type} value={type}>
                  {RESOURCE_TYPE_META[type]?.label || type}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setResourceFloorFilter("all");
            setResourceTypeFilter("all");
          }}
          className="h-9 w-full rounded-lg border-border text-xs text-muted-foreground"
        >
          Reset filters
        </Button>
      </FilterButton>
      )}

    </div>

    <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {chips.map(([value, label, count]) => (
        <button
          key={value}
          type="button"
          onClick={() => setResourceStatusFilter(value)}
          aria-pressed={resourceStatusFilter === value}
          className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
            resourceStatusFilter === value
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card text-muted-foreground hover:bg-muted"
          }`}
        >
          {label} <span className="tabular-nums opacity-80">{count}</span>
        </button>
      ))}
    </div>
    </div>
  );
}
