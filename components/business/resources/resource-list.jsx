"use client";

/* The resources of a business, with their row actions. */

import { Armchair, Pencil, Trash2, Power } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TYPE_ICONS } from "./resource-form";
import StatusBadge from "@/components/common/status-badge";
import EmptyState from "@/components/common/empty-state";
import RowActions from "@/components/common/row-actions";

export function ResourceList({
  resources,
  resourceLimit,
  resourceCount,
  atResourceLimit,
  openCreate,
  openEdit,
  toggleActive,
  deleteResource,
}) {
  return (
    <Card className="p-5">
      {resourceLimit != null && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold">Rooms &amp; room types</h2>
            <p className="text-xs text-muted-foreground">
              {atResourceLimit
                ? `You have used all ${resourceLimit} room types. Remove one to add another.`
                : `${resourceCount} of ${resourceLimit} room types used.`}
            </p>
          </div>

          <Button
            size="sm"
            variant="outline"
            disabled={atResourceLimit}
            onClick={openCreate}
          >
            Add room type
          </Button>
        </div>
      )}

      {!resources.length ? (
        <EmptyState
          icon={Armchair}
          title={resourceLimit != null ? "No room types yet" : "No resources yet"}
          description={
            resourceLimit != null
              ? "Add the rooms or suites guests can book."
              : "Add tables, rooms, beds, seats or parking spots - customers choose one during booking."
          }
        />
      ) : (
        <div className="divide-y">
          {resources.map((resource) => {
            const Icon = TYPE_ICONS[resource.type] || Armchair;

            return (
              <div
                key={resource.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-lg ${ resource.isActive ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground" }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>

                  <div>
                    <div className="text-sm font-bold">
                      {resource.name}
                      {resource.zone && (
                        <StatusBadge className="ml-2">
                          {resource.zone}
                        </StatusBadge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground capitalize">
                      {resource.type} · {resource.capacity} seat
                      {resource.capacity !== 1 ? "s" : ""} · qty{" "}
                      {resource.stockQty ?? 1}
                      {Number(resource.price) > 0
                        ? ` · ₹${Number(resource.price).toLocaleString(
                            "en-IN",
                          )}/night`
                        : ""}{" "}
                      · {resource.bookingsToday} booking
                      {resource.bookingsToday !== 1 ? "s" : ""} today
                    </div>

                    {resource.description && (
                      <div className="mt-1 line-clamp-1 max-w-md text-xs text-muted-foreground">
                        {resource.description}
                      </div>
                    )}

                    {Array.isArray(resource.amenities) &&
                      resource.amenities.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {resource.amenities.slice(0, 5).map((amenity) => (
                            <span
                              key={amenity}
                              className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
                            >
                              {amenity}
                            </span>
                          ))}

                          {resource.amenities.length > 5 && (
                            <span className="px-1 text-[10px] font-medium text-muted-foreground">
                              +{resource.amenities.length - 5} more
                            </span>
                          )}
                        </div>
                      )}
                  </div>
                </div>

                <RowActions
                  className="sm:hidden"
                  label={`Actions for ${resource.name}`}
                  actions={[
                    { label: "Edit", icon: Pencil, onSelect: () => openEdit(resource) },
                    { label: resource.isActive ? "Disable" : "Enable", icon: Power, onSelect: () => toggleActive(resource) },
                    { label: "Delete", icon: Trash2, onSelect: () => deleteResource(resource), destructive: true },
                  ]}
                />

                <div className="hidden gap-1.5 sm:flex">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => toggleActive(resource)}
                  >
                    {resource.isActive ? "Disable" : "Enable"}
                  </Button>

                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => openEdit(resource)}
                    aria-label={`Edit ${resource.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>

                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => deleteResource(resource)}
                    className="text-danger hover:bg-danger-surface"
                    aria-label={`Delete ${resource.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
