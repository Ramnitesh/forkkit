"use client";

import { Briefcase } from "lucide-react";
import AppPagination from "@/components/ui/app-pagination";
import { STAGE_THEMES, DEFAULT_STAGE_THEME, STAGE_HINTS } from "./stage-theme";
import { BookingCards } from "./booking-cards";
import { BookingTable } from "./booking-table";

export function BookingList({
  resourceActiveStage,
  selectedResource,
  visible,
  stageFiltered,
  resourceSafePage,
  resourceTotalPages,
  resourcePageSize,
  setResourcePage,
  setResourcePageSize,
  paged,
  openResourceBookingOrder,
  isSalon,
  stages,
  bookingSteps,
  openInvoice,
}) {
  return (
    <main className="bg-card rounded-xl border border-border shadow-none overflow-hidden">
      <div className="flex flex-col justify-between gap-2 border-b border-border bg-gradient-to-r from-white to-orange-50/40 px-5 py-3.5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground shrink-0">
            Current Stage:
          </span>
          <span
            className={`px-2 py-0.5 rounded border text-xs font-semibold ${(STAGE_THEMES[resourceActiveStage?.key] || DEFAULT_STAGE_THEME).badgeActive}`}
          >
            {resourceActiveStage
              ? STAGE_HINTS[resourceActiveStage.key] ||
                resourceActiveStage.label
              : "All stages"}
          </span>
          <span className="text-[11px] text-muted-foreground/60 truncate">
            Bookings for{" "}
            {selectedResource?.name || "Resource"}
          </span>
        </div>
        <div className="text-xs text-muted-foreground shrink-0 flex items-center gap-1">
          <Briefcase className="h-3.5 w-3.5" />
          Showing{" "}
          <span className="font-semibold text-foreground">
            {visible.length}
          </span>{" "}
          of{" "}
          <span className="font-semibold text-foreground">
            {stageFiltered.length}
          </span>{" "}
          matching items
        </div>
      </div>
      <BookingCards
        paged={paged}
        openResourceBookingOrder={openResourceBookingOrder}
        isSalon={isSalon}
      />
      <BookingTable
        paged={paged}
        stages={stages}
        bookingSteps={bookingSteps}
        openResourceBookingOrder={openResourceBookingOrder}
        isSalon={isSalon}
        openInvoice={openInvoice}
      />
      <AppPagination
        page={resourceSafePage}
        totalPages={resourceTotalPages}
        totalItems={visible.length}
        pageSize={resourcePageSize}
        onPageChange={setResourcePage}
        onPageSizeChange={(size) => {
          setResourcePageSize(size);
          setResourcePage(1);
        }}
        itemLabel="bookings"
        className="bg-muted/50"
      />
    </main>
  );
}
