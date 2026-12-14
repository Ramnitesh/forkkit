"use client";

import { AlertTriangle, Plus, Pencil } from "lucide-react";
import Link from "next/link";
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
  canEditResources,
}) {
  return (
    <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
      {visibleResources.map(({ resource, live }) => {
        const isUnmapped = Boolean(resource.isUnmapped);
        const meta = isUnmapped
          ? { label: "Unmapped bookings", icon: AlertTriangle }
          : RESOURCE_TYPE_META[resource.type] ||
            RESOURCE_TYPE_META.other;
        const Icon = meta.icon;
        const isVacated = live.key === "vacated";
        const isInUse =
          live.key === "reserved" || live.key === "partial";
        const hasVacateTime =
          isVacated || live.detail?.startsWith("Vacates ");
        const vacateTimeLabel =
          live.key === "vacated" ? "Vacated at" : "Vacates at";
        const vacateTime = live.detail?.replace(
          /^Vacates?\s+/,
          "",
        );
        const todayCount = Number(resource.bookingsToday || 0);
        const resourceAmenities = Array.isArray(
          resource.amenities,
        )
          ? resource.amenities.filter(
              (amenity) =>
                typeof amenity === "string" && amenity.trim(),
            )
          : typeof resource.amenities === "string" &&
              resource.amenities.trim()
            ? [resource.amenities.trim()]
            : [];

        const isSelected =
          resourceBookingsOpen &&
          selectedResource?.id === resource.id;

        return (
          <div
            key={resource.id}
            role="button"
            tabIndex={0}
            aria-label={`Open bookings for ${resource.name}`}
            onClick={(event) => {
              if (event.target.closest("button, a")) return;
              openResourceBookings(resource);
            }}
            onKeyDown={(event) => {
              if (
                event.target === event.currentTarget &&
                (event.key === "Enter" || event.key === " ")
              ) {
                event.preventDefault();
                openResourceBookings(resource);
              }
            }}
            className={`group flex min-h-[164px] cursor-pointer flex-col overflow-hidden rounded-xl border border-t-2 transition duration-200 hover:-translate-y-0.5 hover:shadow-none ${
              isUnmapped
                ? "border-l-4 border-warning border-t-warning bg-warning-surface"
                : isVacated
                  ? "border-primary border-t-warning bg-primary/10"
                  : isInUse
                    ? "border-info border-t-info bg-info-surface"
                    : "border-t-border bg-card"
            } ${
              isSelected
                ? "border-border ring-2 ring-border/10"
                : isUnmapped
                  ? "hover:border-warning"
                  : isVacated
                    ? "hover:border-warning"
                    : isInUse
                      ? "hover:border-info"
                      : "border-[#dce7f8] hover:border-[#c8d8ef] hover:border-t-border"
            }`}
          >
            <ResourceCard
              openResourceBookings={openResourceBookings}
              resource={resource}
              isSelected={isSelected}
              isUnmapped={isUnmapped}
              isVacated={isVacated}
              isInUse={isInUse}
              Icon={Icon}
              meta={meta}
              todayCount={todayCount}
              resourceAmenities={resourceAmenities}
              live={live}
              hasVacateTime={hasVacateTime}
              vacateTimeLabel={vacateTimeLabel}
              vacateTime={vacateTime}
            />

            <div
              className={`flex items-center gap-2 border-t px-3 py-1.5 ${
                isVacated
                  ? "border-primary/20 bg-primary/5"
                  : isInUse
                    ? "border-info/30 bg-info-surface/70"
                    : "border-[#e6eefb]"
              }`}
            >
              {canCreateResourceBookings && !isUnmapped ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={resource.isActive === false}
                  onClick={() =>
                    openCreateBookingForResource(resource)
                  }
                  className="h-7 flex-1 rounded-full bg-primary px-2 text-[10px] font-semibold text-primary-foreground shadow-none hover:bg-primary/90"
                >
                  <Plus className="mr-1 h-3 w-3" />
                  New booking
                </Button>
              ) : (
                <span className="text-[10px] text-muted-foreground/60">
                  View bookings
                </span>
              )}

              {canEditResources && !isUnmapped && (
                <Link
                  href={`/business/resources?edit=${encodeURIComponent(
                    resource.id,
                  )}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-medium transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                >
                  <Pencil className="h-3 w-3 text-foreground" />
                  Edit
                </Link>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
