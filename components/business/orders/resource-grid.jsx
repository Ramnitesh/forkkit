"use client";

import { AlertTriangle, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RESOURCE_TYPE_META } from "./resource-state";
import { ResourceCard } from "./resource-card";

export function ResourceGrid({
  visibleResources,
  resourceBookingsOpen,
  selectedResource,
  openResourceBookings,
  canCreateResourceBookings,
  openCreateBookingForResource,
}) {
  return (
    <div className="grid grid-cols-2 mt-3 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-4">
      {visibleResources.map(({ resource, live }) => {
        const isUnmapped = Boolean(resource.isUnmapped);
        const meta = isUnmapped
          ? { label: "Unmapped bookings", icon: AlertTriangle }
          : RESOURCE_TYPE_META[resource.type] || RESOURCE_TYPE_META.other;
        const isSelected = resourceBookingsOpen && selectedResource?.id === resource.id;
        const canBook = canCreateResourceBookings && !isUnmapped;

        return (
          <div
            key={resource.id}
            className={`relative flex flex-col overflow-hidden rounded-xl border bg-card transition-colors hover:border-primary/40 ${
              isSelected ? "border-primary" : "border-border"
            } ${resource.isActive === false ? "opacity-60" : ""}`}
          >
            <ResourceCard
              openResourceBookings={openResourceBookings}
              resource={resource}
              isSelected={isSelected}
              isUnmapped={isUnmapped}
              Icon={meta.icon}
              live={live}
              todayCount={Number(resource.bookingsToday || 0)}
            />

            {canBook && (
              <Button
                type="button"
                size="icon"
                disabled={resource.isActive === false}
                onClick={() => openCreateBookingForResource(resource)}
                aria-label={`New booking for ${resource.name}`}
                title="New booking"
                className="absolute right-2 top-2 h-8 w-8 rounded-full"
              >
                <Plus className="h-4 w-4" />
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}
