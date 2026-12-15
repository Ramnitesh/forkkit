"use client";

import { Armchair } from "lucide-react";
import { getResourceLiveState } from "./resource-state";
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
    <section>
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

        const statusCounts = {
          available: availableCount,
          "in-use": inUseResources.length,
          vacated: vacatedResources.length,
          inactive: inactiveResources.length,
        };

        return (
          <>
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
            />

            {visibleResources.length === 0 && (
              <div className="mt-3 rounded-xl border border-dashed border-border px-6 py-12 text-center">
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
              />
            )}
          </>
        );
      })()}
    </section>
  );
}
