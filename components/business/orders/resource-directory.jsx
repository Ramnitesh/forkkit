"use client";

import { Armchair, CheckCircle2, Clock, CalendarDays } from "lucide-react";
import { getResourceLiveState } from "./resource-state";
import { inr } from "./format";
import { ResourceFilters } from "./resource-filters";
import { ResourceGrid } from "./resource-grid";

export function ResourceDirectory({
  unmappedResource,
  resourceList,
  resourceNow,
  resourceQuery,
  resourceFloorFilter,
  resourceTypeFilter,
  resourceStatusFilter,
  resourceSort,
  setResourceQuery,
  resourceFiltersOpen,
  setResourceFiltersOpen,
  setResourceFloorFilter,
  setResourceTypeFilter,
  setResourceStatusFilter,
  setResourceSort,
  canEditResources,
  resourceBookingsOpen,
  selectedResource,
  openResourceBookings,
  canCreateResourceBookings,
  openCreateBookingForResource,
}) {
  return (
    <section className="bg-card rounded-xl border border-border shadow-none overflow-hidden">
      <div className="flex flex-col gap-3 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Armchair className="h-4 w-4 text-muted-foreground" />
            Resources
          </h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground sm:text-xs">
            <span className="sm:hidden">
              Tap a resource to see bookings.
            </span>
            <span className="hidden sm:inline">
              Live availability. Click a resource to see every booking,
              appointment price and linked order. Bookings without a
              resource sit under Other / Unmapped.
            </span>
          </p>
        </div>
      </div>

      {(() => {
        const directoryResources =
          Number(unmappedResource?.bookingsTotal || 0) > 0
            ? [...resourceList, unmappedResource]
            : resourceList;
        const resourcesWithLiveState = directoryResources.map(
          (resource) => ({
            resource,
            live: resource.isUnmapped
              ? {
                  key: "unmapped",
                  label: "Unmapped",
                  detail: "Bookings not linked to a resource",
                  badge:
                    "border-warning/30 bg-warning-surface text-warning-foreground",
                  dot: "bg-warning-surface0",
                }
              : getResourceLiveState(resource, resourceNow),
          }),
        );
        const activeResources = resourcesWithLiveState.filter(
          ({ resource, live }) =>
            !resource.isUnmapped && live.key !== "inactive",
        );
        const availableCount = activeResources.filter(
          ({ live }) => live.key === "open",
        ).length;
        const inUseResources = activeResources.filter(
          ({ live }) => live.key === "reserved" || live.key === "partial",
        );
        const vacatedResources = activeResources.filter(
          ({ live }) => live.key === "vacated",
        );
        const inactiveResources = resourcesWithLiveState.filter(
          ({ resource, live }) =>
            !resource.isUnmapped && live.key === "inactive",
        );
        const occupiedPercent = activeResources.length
          ? Math.round(
              (inUseResources.length / activeResources.length) * 100,
            )
          : 0;
        const dailyPotential = activeResources.reduce(
          (total, { resource }) =>
            total +
            Math.max(0, Number(resource.price) || 0) *
              Math.max(1, Number(resource.stockQty) || 1),
          0,
        );
        const floors = [
          ...new Set(
            resourceList
              .map((resource) => String(resource.zone || "").trim())
              .filter(Boolean),
          ),
        ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
        const resourceTypes = [
          ...new Set(
            resourceList.map((resource) => resource.type).filter(Boolean),
          ),
        ].sort();
        const query = resourceQuery.trim().toLowerCase();
        const visibleResources = resourcesWithLiveState
          .filter(({ resource, live }) => {
            const matchesQuery =
              !query ||
              [resource.name, resource.type, resource.zone]
                .filter(Boolean)
                .some((value) =>
                  String(value).toLowerCase().includes(query),
                );
            const matchesFloor =
              resourceFloorFilter === "all" ||
              String(resource.zone || "").trim() === resourceFloorFilter;
            const matchesType =
              resourceTypeFilter === "all" ||
              resource.type === resourceTypeFilter;
            const matchesStatus =
              resourceStatusFilter === "all" ||
              (resourceStatusFilter === "available" &&
                live.key === "open") ||
              (resourceStatusFilter === "in-use" &&
                (live.key === "reserved" || live.key === "partial")) ||
              (resourceStatusFilter === "vacated" &&
                live.key === "vacated") ||
              (resourceStatusFilter === "inactive" &&
                live.key === "inactive");

            return (
              matchesQuery && matchesFloor && matchesType && matchesStatus
            );
          })
          .sort((a, b) =>
            resourceSort === "price"
              ? Number(b.resource.price || 0) -
                Number(a.resource.price || 0)
              : String(a.resource.name || "").localeCompare(
                  String(b.resource.name || ""),
                  undefined,
                  { numeric: true, sensitivity: "base" },
                ),
          );

        const vacatedSummary = vacatedResources[0];
        const vacatedTime = vacatedSummary?.live.detail?.replace(
          /^Vacated\s+/,
          "",
        );
        const statusCounts = {
          available: availableCount,
          "in-use": inUseResources.length,
          vacated: vacatedResources.length,
          inactive: inactiveResources.length,
        };

        return (
          <>
            <div className="flex snap-x gap-2 overflow-x-auto border-b border-border bg-muted/50 p-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>div]:w-[136px] [&>div]:min-w-[136px] [&>div]:shrink-0 [&>div]:snap-start [&>div]:p-2.5 [&>div>div>span]:hidden md:grid md:grid-cols-2 md:gap-2.5 md:overflow-visible md:p-3 md:[&>div]:w-auto md:[&>div]:min-w-0 md:[&>div]:p-3 md:[&>div>div>span]:flex xl:grid-cols-5">
              <div className="rounded-xl border border-border bg-card p-3 shadow-none">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Total resources
                    </p>
                    <p className="mt-1 text-lg font-bold leading-none text-foreground md:text-xl">
                      {resourceList.length}
                    </p>
                    <p className="mt-1 hidden text-[10px] text-muted-foreground md:block">
                      {floors.length
                        ? floors.length === 1
                          ? `Across ${floors[0]}`
                          : `Across ${floors.length} floors`
                        : "All locations"}
                    </p>
                  </div>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Armchair className="h-4 w-4" />
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-success/30 bg-success-surface/60 p-3 shadow-none">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-success">
                      Available now
                    </p>
                    <p className="mt-1 text-lg font-bold leading-none text-foreground md:text-xl">
                      {availableCount}
                    </p>
                    <p className="mt-1 hidden text-[10px] text-success md:block">
                      Ready to book
                    </p>
                  </div>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-success-surface text-success">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-info/30 bg-info-surface/70 p-3 shadow-none">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-info">
                      In use
                    </p>
                    <p className="mt-1 text-lg font-bold leading-none text-foreground md:text-xl">
                      {inUseResources.length}
                    </p>
                    <p className="mt-1 hidden text-[10px] text-info md:block">
                      Currently occupied
                    </p>
                  </div>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-info-surface text-info">
                    <Clock className="h-4 w-4" />
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-primary/20 bg-primary/5/70 p-3 shadow-none">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-primary">
                      Vacated
                    </p>
                    <p className="mt-1 text-lg font-bold leading-none text-foreground md:text-xl">
                      {vacatedResources.length}
                    </p>
                    <p className="mt-1 hidden truncate text-[10px] text-warning-foreground md:block">
                      {vacatedSummary
                        ? `${vacatedSummary.resource.name} · ${vacatedTime}`
                        : "None recently"}
                    </p>
                  </div>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Clock className="h-4 w-4" />
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-muted p-3 shadow-none">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Inactive
                    </p>
                    <p className="mt-1 text-lg font-bold leading-none text-foreground md:text-xl">
                      {inactiveResources.length}
                    </p>
                    <p className="mt-1 hidden text-[10px] text-muted-foreground md:block">
                      Not taking bookings
                    </p>
                  </div>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Armchair className="h-4 w-4" />
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 border-b border-border bg-muted/30 p-2.5 sm:gap-2.5 sm:p-3">
              <div className="rounded-lg border border-info/30 bg-info-surface/50 p-2.5 sm:p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-full min-w-0">
                    <p className="text-[9px] font-semibold uppercase leading-tight tracking-wide text-info-foreground sm:text-[10px]">
                      Today&apos;s occupancy
                    </p>
                    <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
                      <span className="text-base font-bold leading-none text-foreground sm:text-lg">
                        {occupiedPercent}%
                      </span>
                      <span className="text-[9px] font-medium text-muted-foreground sm:text-[10px]">
                        {inUseResources.length}/{activeResources.length} in
                        use
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-info-surface">
                      <div
                        className="h-full rounded-full bg-info-surface0 transition-all"
                        style={{ width: `${occupiedPercent}%` }}
                      />
                    </div>
                  </div>
                  <span className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-info-surface text-info-foreground sm:flex">
                    <CalendarDays className="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>
              <div className="rounded-lg border border-danger/30 bg-danger-surface/50 p-2.5 sm:p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[9px] font-semibold uppercase leading-tight tracking-wide text-danger sm:text-[10px]">
                      Est. revenue
                    </p>
                    <p className="mt-1 truncate text-base font-bold leading-none text-foreground sm:text-lg">
                      {inr(dailyPotential)}
                    </p>
                    <p className="mt-1 text-[9px] text-muted-foreground sm:text-[10px]">
                      Daily potential
                    </p>
                  </div>
                  <span className="hidden h-7 w-7 items-center justify-center rounded-lg bg-danger-surface text-danger sm:flex">
                    <span className="text-base font-semibold">₹</span>
                  </span>
                </div>
              </div>
            </div>

            <ResourceFilters
              resourceQuery={resourceQuery}
              setResourceQuery={setResourceQuery}
              resourceFiltersOpen={resourceFiltersOpen}
              setResourceFiltersOpen={setResourceFiltersOpen}
              resourceFloorFilter={resourceFloorFilter}
              resourceTypeFilter={resourceTypeFilter}
              resourceStatusFilter={resourceStatusFilter}
              resourceSort={resourceSort}
              setResourceFloorFilter={setResourceFloorFilter}
              floors={floors}
              setResourceTypeFilter={setResourceTypeFilter}
              resourceTypes={resourceTypes}
              setResourceStatusFilter={setResourceStatusFilter}
              resourceList={resourceList}
              statusCounts={statusCounts}
              setResourceSort={setResourceSort}
              canEditResources={canEditResources}
            />

            {visibleResources.length === 0 && (
              <div className="px-6 py-12 text-center">
                <Armchair className="mx-auto h-8 w-8 text-muted-foreground/60" />
                <p className="mt-2 text-sm font-semibold text-foreground">
                  No resources found
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {directoryResources.length === 0
                    ? "Add tables, rooms, beds or seats in Resources first."
                    : "Nothing matches these filters."}
                </p>
              </div>
            )}
            {visibleResources.length > 0 && (
              <ResourceGrid
                visibleResources={visibleResources}
                resourceBookingsOpen={resourceBookingsOpen}
                selectedResource={selectedResource}
                openResourceBookings={openResourceBookings}
                canCreateResourceBookings={canCreateResourceBookings}
                openCreateBookingForResource={openCreateBookingForResource}
                canEditResources={canEditResources}
              />
            )}
          </>
        );
      })()}
    </section>
  );
}
