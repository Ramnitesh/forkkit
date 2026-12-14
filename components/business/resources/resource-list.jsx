"use client";

/* The resources of a business, a page at a time, with their row actions. */

import { Armchair, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import DataList from "@/components/common/data-list";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { RESOURCE_COLUMNS, ResourceCard, resourceActions } from "./resource-columns";

export function ResourceList({
  resources,
  resourceLimit,
  resourceCount,
  atResourceLimit,
  openCreate,
  showAllQr,
  ...actions
}) {
  const { pageRows, pagination } = useClientPagination(resources);
  const hasActive = resources.some((resource) => resource.isActive);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold">
            {resourceLimit != null ? "Rooms & room types" : "All resources"}
          </h2>
          <p className="text-xs text-muted-foreground">
            {resourceLimit == null
              ? "Scan a resource's QR code to order or book it."
              : atResourceLimit
                ? `You have used all ${resourceLimit} room types. Remove one to add another.`
                : `${resourceCount} of ${resourceLimit} room types used.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasActive && (
            <Button size="sm" variant="outline" onClick={showAllQr}>
              <QrCode className="mr-1.5 h-4 w-4" />
              QR codes
            </Button>
          )}
          {resourceLimit != null && (
            <Button size="sm" variant="outline" disabled={atResourceLimit} onClick={openCreate}>
              Add room type
            </Button>
          )}
        </div>
      </div>

      <DataList
        columns={RESOURCE_COLUMNS}
        rows={pageRows}
        rowActions={(resource) => resourceActions(resource, actions)}
        renderCard={(resource) => <ResourceCard resource={resource} />}
        pagination={pagination}
        itemLabel="resources"
        empty={{
          icon: Armchair,
          title: resourceLimit != null ? "No room types yet" : "No resources yet",
          description:
            resourceLimit != null
              ? "Add the rooms or suites guests can book."
              : "Add tables, rooms, beds, seats or parking spots - customers choose one during booking.",
        }}
      />
    </div>
  );
}
