"use client";

import { Search, Plus } from "lucide-react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { FilterButton } from "@/components/business/shared/filter-button";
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
  canEditResources,
}) {
  return (
    <div className="flex items-center gap-2 border-b border-border p-3">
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

      <FilterButton
        open={resourceFiltersOpen}
        onOpenChange={setResourceFiltersOpen}
        activeCount={
          [
            resourceFloorFilter !== "all",
            resourceTypeFilter !== "all",
            resourceStatusFilter !== "all",
            resourceSort !== "name",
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

        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Status
          </div>
          <Select
            value={resourceStatusFilter}
            onValueChange={setResourceStatusFilter}
          >
            <SelectTrigger className="h-9 w-full rounded-lg border-border bg-card text-xs">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                All ({resourceList.length})
              </SelectItem>
              <SelectItem value="available">
                Available ({statusCounts.available})
              </SelectItem>
              <SelectItem value="in-use">
                In use ({statusCounts["in-use"]})
              </SelectItem>
              <SelectItem value="vacated">
                Vacated ({statusCounts.vacated})
              </SelectItem>
              <SelectItem value="inactive">
                Inactive ({statusCounts.inactive})
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Sort
          </div>
          <Select
            value={resourceSort}
            onValueChange={setResourceSort}
          >
            <SelectTrigger className="h-9 w-full rounded-lg border-border bg-card text-xs">
              <SelectValue placeholder="Sort resources" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="name">Resource name</SelectItem>
              <SelectItem value="price">
                Price (high to low)
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setResourceFloorFilter("all");
            setResourceTypeFilter("all");
            setResourceStatusFilter("all");
            setResourceSort("name");
          }}
          className="h-9 w-full rounded-lg border-border text-xs text-muted-foreground"
        >
          Reset filters
        </Button>
      </FilterButton>

      {canEditResources && (
        <Button
          asChild
          variant="outline"
          className="h-9 shrink-0 rounded-lg px-2.5 text-xs sm:px-3 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
        >
          <Link href="/business/resources">
            <Plus className="h-3.5 w-3.5 sm:mr-1.5" />
            <span className="hidden sm:inline">Add resource</span>
          </Link>
        </Button>
      )}
    </div>
  );
}
