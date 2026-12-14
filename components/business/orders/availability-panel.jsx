"use client";

import { ArrowLeft, Plus, Pencil, CalendarDays, CalendarClock } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export function AvailabilityPanel({
  closeResourceBookings,
  ResourceIcon,
  selectedResource,
  live,
  meta,
  canCreateResourceBookings,
  openCreateBookingForResource,
  canEditResources,
  resourceBookings,
  overallUpcoming,
  overallPast,
  setResourceDetailTab,
  resourceDetailTab,
}) {
  return (
    <div className="relative overflow-hidden border-b border-border bg-gradient-to-br from-slate-50 via-white to-orange-50/60 px-5 pb-5 pt-4 sm:px-6">
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-orange-500 via-rose-500 to-orange-400" />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {/* BACK - return to the all-resources directory */}
          <button
            type="button"
            onClick={closeResourceBookings}
            title="Back to all resources"
            aria-label="Back to all resources"
            className="mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border shadow-none transition bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-none shadow-none">
            <ResourceIcon className="h-5 w-5" />
          </span>

          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="truncate text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {selectedResource?.name || "Resource"}
            </h2>

            {live && (
              <span
                className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${live.badge}`}
              >
                {live.label}
              </span>
            )}

            <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-[11px] font-medium text-muted-foreground [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <span className="capitalize">{meta.label}</span>

              {selectedResource?.zone && (
                <>
                  <span className="text-muted-foreground/60">
                    ·
                  </span>
                  <span>{selectedResource.zone}</span>
                </>
              )}

              {Number(selectedResource?.capacity) > 0 && (
                <>
                  <span className="text-muted-foreground/60">
                    ·
                  </span>
                  <span>
                    {selectedResource.capacity} seat
                    {Number(selectedResource.capacity) === 1
                      ? ""
                      : "s"}
                  </span>
                </>
              )}

              {Number(selectedResource?.stockQty) > 1 && (
                <>
                  <span className="text-muted-foreground/60">
                    ·
                  </span>
                  <span>{selectedResource.stockQty} units</span>
                </>
              )}

              {Number(selectedResource?.price || 0) > 0 && (
                <>
                  <span className="text-muted-foreground/60">
                    ·
                  </span>
                  <span className="font-semibold text-primary">
                    ₹
                    {Number(selectedResource.price).toLocaleString(
                      "en-IN",
                    )}{" "}
                    / night
                  </span>
                </>
              )}

              {live?.detail && (
                <>
                  <span className="text-muted-foreground/60">
                    ·
                  </span>
                  <span className="text-muted-foreground/60">
                    {live.detail}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCreateResourceBookings && selectedResource && (
            <Button
              type="button"
              size="sm"
              disabled={selectedResource.isActive === false}
              onClick={() =>
                openCreateBookingForResource(selectedResource)
              }
              className="h-9 rounded-xl bg-primary text-primary-foreground px-3 text-xs text-primary-foreground shadow-none hover:bg-primary/90"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New booking
            </Button>
          )}

          {canEditResources && selectedResource && (
            <Link
              href={`/business/resources?edit=${encodeURIComponent(
                selectedResource.id,
              )}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold shadow-none transition bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit resource
            </Link>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-border/80 bg-card/80 px-2 py-2 shadow-none backdrop-blur md:px-3">
            <div className="text-[9px] font-semibold uppercase leading-tight tracking-wide text-muted-foreground/60 md:text-[10px]">
              Total bookings
            </div>
            <div className="text-base font-bold text-foreground md:text-lg">
              {resourceBookings.length}
            </div>
          </div>

          <div className="rounded-xl border border-border/80 bg-card/80 px-2 py-2 shadow-none backdrop-blur md:px-3">
            <div className="text-[9px] font-semibold uppercase leading-tight tracking-wide text-muted-foreground/60 md:text-[10px]">
              Upcoming
            </div>
            <div className="text-base font-bold text-success md:text-lg">
              {overallUpcoming}
            </div>
          </div>

          <div className="rounded-xl border border-border/80 bg-card/80 px-2 py-2 shadow-none backdrop-blur md:px-3">
            <div className="text-[9px] font-semibold uppercase leading-tight tracking-wide text-muted-foreground/60 md:text-[10px]">
              Past
            </div>
            <div className="text-base font-bold text-muted-foreground md:text-lg">
              {overallPast}
            </div>
          </div>
        </div>

        {/* DETAIL TABS - bookings list vs. calendar grid,
            the two views the resource owns */}
        <div className="inline-flex w-full items-center gap-1 rounded-xl border border-border bg-card p-1 shadow-none lg:w-auto">
          <button
            type="button"
            onClick={() => setResourceDetailTab("bookings")}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition ${resourceDetailTab === "bookings" ? "bg-primary text-primary-foreground shadow-none" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Bookings
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${resourceDetailTab === "bookings" ? "bg-card/15 text-primary-foreground" : "bg-muted text-muted-foreground"}`}
            >
              {resourceBookings.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setResourceDetailTab("calendar")}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition ${resourceDetailTab === "calendar" ? "bg-primary text-primary-foreground shadow-none" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
          >
            <CalendarClock className="h-3.5 w-3.5" />
            Calendar View
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${resourceDetailTab === "calendar" ? "bg-card/15 text-primary-foreground" : "bg-muted text-muted-foreground"}`}
            >
              {resourceBookings.length}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
