"use client";

import { AlertTriangle, Loader2, CalendarDays } from "lucide-react";
import { withOrphanStage, buildStages, stageKeyForStatus } from "@/lib/orders/order-status-config";
import { RESOURCE_TYPE_META, getResourceLiveState } from "./resource-state";
import { parseBookingMoment, getBookingEndMoment } from "./booking-time";
import { getDateKey, getFirstDayOfMonth, getDaysInMonth } from "./format";
import { AvailabilityPanel } from "./availability-panel";
import { BookingStageStrip } from "./booking-stage-strip";
import { BookingFilters } from "./booking-filters";
import { BookingList } from "./booking-list";
import { BookingCalendar } from "./booking-calendar";

export function ResourceBookings({
  resourceDetailRef,
  selectedResource,
  resourceNow,
  resourceBookings,
  resolvedStatusConfig,
  resourceSearch,
  resourceDateRange,
  resourcePay,
  resourceStageFilter,
  resourceBookingView,
  resourcePageSize,
  resourcePage,
  resourceCalendarMonth,
  setResourceCalendarMonth,
  setResourceCalendarDate,
  resourceCalendarDate,
  resourceDetailTab,
  resourceBookingsLoading,
  closeResourceBookings,
  canCreateResourceBookings,
  openCreateBookingForResource,
  canEditResources,
  setResourceDetailTab,
  resourceStageStripRef,
  activeResourceStageRef,
  setResourceStageFilter,
  setResourceSearch,
  setResourcePage,
  resourceBookingFiltersOpen,
  setResourceBookingFiltersOpen,
  resourceDateCustomMode,
  setResourceDateCustomMode,
  setResourceRangeDraft,
  setResourceDatePreset,
  setResourcePayFilter,
  resourceRangeDraft,
  setResourceCustomRange,
  clearResourceFilters,
  setResourcePageSize,
  openResourceBookingOrder,
  isSalon,
  stages,
  openInvoice,
  statusConfig,
  staffNameById,
}) {
  return (
    <section
      ref={resourceDetailRef}
      className="scroll-mt-24 overflow-hidden rounded-xl border border-border bg-card shadow-none"
    >
      {(() => {
        const isUnmapped = Boolean(selectedResource?.isUnmapped);
        const meta = isUnmapped
          ? { label: "Unmapped", icon: AlertTriangle }
          : RESOURCE_TYPE_META[selectedResource?.type] ||
            RESOURCE_TYPE_META.other;
        const ResourceIcon = meta.icon;
        const live = selectedResource
          ? isUnmapped
            ? {
                badge:
                  "border-warning/30 bg-warning-surface text-warning-foreground",
                dot: "bg-warning-surface0",
                label: "Needs assignment",
                detail: "No resource linked",
              }
            : getResourceLiveState(selectedResource, resourceNow)
          : null;
        const nowMs = resourceNow.getTime();
        const withMoment = resourceBookings.map((booking) => ({
          booking,
          start: parseBookingMoment(
            booking.scheduledAt || booking.createdAt,
          ),
          end: getBookingEndMoment(booking),
        }));
        const isPast = ({ booking, start, end }) => {
          const status = String(
            booking.bookingStatus || booking.orderStatus || "",
          )
            .trim()
            .toLowerCase();

          if (status === "completed" || status === "cancelled") {
            return true;
          }

          const moment = end || start;

          return moment ? moment.getTime() < nowMs : false;
        };
        const overallUpcoming = withMoment.filter(
          (item) => !isPast(item),
        ).length;
        const overallPast = withMoment.length - overallUpcoming;
        /*
         * Workflow steps for THIS panel, built from the tenant's
         * "bookings" workflow (Settings → Status workflow) rather than
         * the tab-scoped stages the top list uses - the Resources tab
         * runs the "all" union. Plain local derivation (no memo), the
         * same approach the calendar data below takes, keeps the panel
         * render self-contained: labels, step order and the completed/
         * cancelled/orphan buckets therefore always speak bookings.
         */
        const bookingStages = withOrphanStage(
          buildStages(resolvedStatusConfig, "bookings"),
        );
        const bookingSteps = bookingStages.filter(
          (stage) => !stage.terminal && !stage.orphan,
        );
        const stageKeyFor = (booking) =>
          stageKeyForStatus(
            bookingStages,
            booking.bookingStatus || booking.orderStatus || booking.status,
          );
        /*
         * The main listing applies date/pay/status filters server-side;
         * this panel runs the same gates over the bookings already
         * loaded FOR THE OPEN RESOURCE ONLY, so a tenant can never see
         * another resource's bookings here.
         */
        const search = resourceSearch.trim().toLowerCase();
        const resourceFromMs = resourceDateRange?.from
          ? new Date(resourceDateRange.from).getTime()
          : null;
        const resourceToMs = resourceDateRange?.to
          ? new Date(resourceDateRange.to).getTime()
          : null;

        const recordSearchText = (booking) => {
          const recordId =
            booking.bookingId || booking.orderId || booking.id || "";
          const name = booking.customer?.name || "";
          const phone = booking.customer?.phone || "";

          return {
            id: String(recordId).toLowerCase(),
            text: `${name}\n${phone}`.toLowerCase(),
          };
        };

        const scopeFiltered = withMoment.filter((item) => {
          const booking = item.booking;
          const startMs = item.start?.getTime();

          /*
           * Half-open window against the booking's fulfillment moment,
           * the same From >= start / < end shape the main list uses.
           */
          if (
            resourceFromMs !== null &&
            (!startMs || startMs < resourceFromMs)
          ) {
            return false;
          }

          if (resourceToMs !== null && startMs && startMs >= resourceToMs) {
            return false;
          }

          const payStatus = String(booking.paymentStatus || "unpaid")
            .trim()
            .toLowerCase();

          if (resourcePay === "paid" && payStatus !== "paid") {
            return false;
          }

          if (resourcePay === "unpaid" && payStatus === "paid") {
            return false;
          }

          if (search) {
            const needle = recordSearchText(booking);

            if (
              !needle.id.includes(search) &&
              !needle.text.includes(search)
            ) {
              return false;
            }
          }

          return true;
        });

        /*
         * The step cards count the filtered dataset (date + payment +
         * search applied, stage not yet picked), matching the way the
         * main listing's cards describe what the list below can show.
         */
        const stageCountsLocal = {};
        for (const item of scopeFiltered) {
          const key = stageKeyFor(item.booking);

          stageCountsLocal[key] = (stageCountsLocal[key] || 0) + 1;
        }

        /*
         * The step card filter narrows before the All/Upcoming/Past
         * pick, so the view pills count exactly what the list can
         * show instead of driftting behind the active step.
         */
        const stageFiltered = resourceStageFilter
          ? scopeFiltered.filter(
              (item) => stageKeyFor(item.booking) === resourceStageFilter,
            )
          : scopeFiltered;

        const visible = stageFiltered.filter((item) => {
          if (resourceBookingView === "all") return true;

          return resourceBookingView === "upcoming"
            ? !isPast(item)
            : isPast(item);
        });

        /*
         * Client-side pagination over the filtered set, with the same
         * page sizes as the main listing's pager.
         */
        const resourceTotalPages = Math.max(
          Math.ceil(visible.length / resourcePageSize),
          1,
        );
        const resourceSafePage = Math.min(
          Math.max(resourcePage, 1),
          resourceTotalPages,
        );
        const paged = visible.slice(
          (resourceSafePage - 1) * resourcePageSize,
          resourceSafePage * resourcePageSize,
        );

        const resourceActiveStage = resourceStageFilter
          ? bookingStages.find((stage) => stage.key === resourceStageFilter)
          : null;
        const resourceHasActiveFilters =
          Boolean(
            resourceSearch.trim() ||
            resourceDateRange?.from ||
            resourceDateRange?.to,
          ) ||
          resourcePay !== "all" ||
          Boolean(resourceStageFilter);
        const groups = [];

        for (const item of visible) {
          const key = item.start ? getDateKey(item.start) : "unscheduled";
          let group = groups.find((candidate) => candidate.key === key);

          if (!group) {
            group = { key, date: item.start, bookings: [] };
            groups.push(group);
          }

          group.bookings.push(item.booking);
        }

        /*
         * Per-resource calendar data - the same month grid the old
         * site-wide "Calendar View" tab rendered, but built from this
         * resource's booking history only. Plain objects (no memo) keep
         * the derivation local to the panel render.
         */
        const resourceCalendarBookings = {};

        for (const item of withMoment) {
          const dayKey = item.start ? getDateKey(item.start) : null;

          if (!dayKey) continue;

          if (!resourceCalendarBookings[dayKey]) {
            resourceCalendarBookings[dayKey] = [];
          }

          resourceCalendarBookings[dayKey].push(item.booking);
        }

        const resourceGridDays = [];
        const resourceMonthOffset = getFirstDayOfMonth(
          resourceCalendarMonth,
        );
        const resourceMonthLength = getDaysInMonth(resourceCalendarMonth);

        for (let i = 0; i < resourceMonthOffset; i++) {
          resourceGridDays.push(null);
        }

        for (let day = 1; day <= resourceMonthLength; day++) {
          resourceGridDays.push(
            new Date(
              resourceCalendarMonth.getFullYear(),
              resourceCalendarMonth.getMonth(),
              day,
            ),
          );
        }

        const goResourceMonth = (delta) =>
          setResourceCalendarMonth(
            (current) =>
              new Date(
                current.getFullYear(),
                current.getMonth() + delta,
                1,
              ),
          );

        const goResourceToday = () => {
          const today = new Date();

          setResourceCalendarMonth(
            new Date(today.getFullYear(), today.getMonth(), 1),
          );
          setResourceCalendarDate(getDateKey(today));
        };

        const resourceDayBookings =
          resourceCalendarBookings[resourceCalendarDate] || [];

        const resourceSelectedDate = resourceCalendarDate
          ? new Date(`${resourceCalendarDate}T12:00:00`)
          : new Date();

        return (
          <>
            <AvailabilityPanel
              closeResourceBookings={closeResourceBookings}
              ResourceIcon={ResourceIcon}
              selectedResource={selectedResource}
              live={live}
              meta={meta}
              canCreateResourceBookings={canCreateResourceBookings}
              openCreateBookingForResource={openCreateBookingForResource}
              canEditResources={canEditResources}
              resourceBookings={resourceBookings}
              overallUpcoming={overallUpcoming}
              overallPast={overallPast}
              setResourceDetailTab={setResourceDetailTab}
              resourceDetailTab={resourceDetailTab}
            />

            <div className="space-y-3 p-3 sm:p-5">
              {/*
                Workflow step cards for THIS resource's bookings - the
                same step-wise stepper the top All / Orders tabs render,
                scoped to one resource. The tenant's "bookings"
                workflow defines the steps; clicking a card narrows the
                list, clicking it again clears it.
              */}
              {selectedResource &&
                resourceDetailTab === "bookings" &&
                !resourceBookingsLoading &&
                resourceBookings.length > 0 && (
                  <BookingStageStrip
                    resourceStageStripRef={resourceStageStripRef}
                    bookingStages={bookingStages}
                    stageCountsLocal={stageCountsLocal}
                    resourceStageFilter={resourceStageFilter}
                    activeResourceStageRef={activeResourceStageRef}
                    setResourceStageFilter={setResourceStageFilter}
                  />
                )}

              {/*
                FILTER TOOLBAR - the same toolbar the main Bookings
                listing renders (search, date presets, All Payments,
                More filters with a custom-range calendar and rows per
                page, Clear). Applied client-side to the bookings
                loaded for this resource only.
              */}
              {resourceDetailTab === "bookings" &&
                !resourceBookingsLoading &&
                resourceBookings.length > 0 && (
                  <BookingFilters
                    resourceSearch={resourceSearch}
                    setResourceSearch={setResourceSearch}
                    setResourcePage={setResourcePage}
                    resourceBookingFiltersOpen={resourceBookingFiltersOpen}
                    setResourceBookingFiltersOpen={setResourceBookingFiltersOpen}
                    resourceHasActiveFilters={resourceHasActiveFilters}
                    resourceDateCustomMode={resourceDateCustomMode}
                    resourceDateRange={resourceDateRange}
                    setResourceDateCustomMode={setResourceDateCustomMode}
                    setResourceRangeDraft={setResourceRangeDraft}
                    setResourceDatePreset={setResourceDatePreset}
                    resourcePay={resourcePay}
                    setResourcePayFilter={setResourcePayFilter}
                    resourceRangeDraft={resourceRangeDraft}
                    setResourceCustomRange={setResourceCustomRange}
                    clearResourceFilters={clearResourceFilters}
                  />
                )}

              {resourceDetailTab === "bookings" ? (
                <>
                  {resourceBookingsLoading ? (
                    <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading bookings…
                    </div>
                  ) : resourceBookings.length === 0 ? (
                    <div className="py-10 text-center">
                      <CalendarDays className="mx-auto h-8 w-8 text-muted-foreground/60" />
                      <p className="mt-2 text-sm font-semibold">
                        {isUnmapped
                          ? "No unlinked bookings"
                          : "No bookings yet"}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {isUnmapped
                          ? "Every booking has a resource linked to it."
                          : "This resource has not been booked yet."}
                      </p>
                    </div>
                  ) : visible.length === 0 ? (
                    <div className="py-10 text-center text-sm text-muted-foreground">
                      {resourceHasActiveFilters
                        ? "No bookings match the selected stage, date or payment filters."
                        : `No ${resourceBookingView} bookings for this resource.`}
                    </div>
                  ) : (
                    <>
                      <BookingList
                        resourceActiveStage={resourceActiveStage}
                        selectedResource={selectedResource}
                        visible={visible}
                        stageFiltered={stageFiltered}
                        resourceSafePage={resourceSafePage}
                        resourceTotalPages={resourceTotalPages}
                        resourcePageSize={resourcePageSize}
                        setResourcePage={setResourcePage}
                        setResourcePageSize={setResourcePageSize}
                        paged={paged}
                        openResourceBookingOrder={openResourceBookingOrder}
                        isSalon={isSalon}
                        stages={stages}
                        bookingSteps={bookingSteps}
                        openInvoice={openInvoice}
                      />
                    </>
                  )}
                </>
              ) : (
                <BookingCalendar
                  goResourceToday={goResourceToday}
                  goResourceMonth={goResourceMonth}
                  resourceCalendarMonth={resourceCalendarMonth}
                  resourceGridDays={resourceGridDays}
                  resourceCalendarBookings={resourceCalendarBookings}
                  resourceCalendarDate={resourceCalendarDate}
                  setResourceCalendarDate={setResourceCalendarDate}
                  resourceSelectedDate={resourceSelectedDate}
                  resourceDayBookings={resourceDayBookings}
                  openResourceBookingOrder={openResourceBookingOrder}
                  statusConfig={statusConfig}
                  staffNameById={staffNameById}
                />
              )}
            </div>
          </>
        );
      })()}
    </section>
  );
}
