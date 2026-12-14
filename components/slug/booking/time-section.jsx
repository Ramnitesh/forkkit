"use client";

import { Clock, ChevronDown } from "lucide-react";
import { getReadableTextColor } from "@/lib/utils";
import { WEEK_DAYS } from "@/lib/business/business-hours";
import { formatTime } from "./date-utils";
import { PERIODS } from "./config";

export function TimeSection({
  slotStep,
  date,
  time,
  timeConfirmed,
  t,
  setTimeConfirmed,
  setShowMoreTimes,
  timeSlots,
  isDayClosed,
  closedDayKey,
  groupedAvailableTimeSlots,
  activePeriod,
  setActivePeriod,
  currentPeriodSlots,
  availablePeriodSlots,
  resources,
  resourceNoun,
  visibleTimeSlots,
  getSlotStatus,
  availabilityLoading,
  selectTime,
  showMoreTimes,
}) {
  return (
    <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-neutral-900">
            Choose time
          </h2>

          <p className="mt-0.5 text-xs text-neutral-500">
            Available every {slotStep} minutes
          </p>
        </div>

        <Clock size={19} className="text-neutral-400" />
      </div>

      {!date ? (
        <div className="rounded-xl bg-neutral-50 px-4 py-5 text-center text-sm text-neutral-500">
          Select a date first.
        </div>
      ) : time && timeConfirmed ? (
        <div
          className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3.5"
          style={{
            borderColor: getReadableTextColor(
              t.primaryColor || "#111827",
            ),

            backgroundColor: `${getReadableTextColor(t.primaryColor || "#111827")}08`,
          }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
              style={{
                backgroundColor: getReadableTextColor(
                  t.primaryColor || "#111827",
                ),
              }}
            >
              <Clock size={18} />
            </div>

            <div className="min-w-0">
              <p className="text-[11px] font-medium text-neutral-500">
                Selected time
              </p>

              <p className="text-base font-bold text-neutral-900">
                {formatTime(time)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setTimeConfirmed(false);

              setShowMoreTimes(false);
            }}
            className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-neutral-600 hover:bg-white"
          >
            Change
          </button>
        </div>
      ) : timeSlots.length === 0 ? (
        <div className="rounded-xl bg-neutral-50 px-4 py-5 text-center">
          <Clock size={22} className="mx-auto text-neutral-400" />

          <p className="mt-2 text-sm font-medium text-neutral-700">
            {isDayClosed
              ? `Closed on ${WEEK_DAYS.find((d) => d.key === closedDayKey)?.label || "this day"}`
              : "No times available"}
          </p>

          <p className="mt-1 text-xs text-neutral-500">
            {isDayClosed
              ? `We're closed every ${WEEK_DAYS.find((d) => d.key === closedDayKey)?.label || "day"}. Please pick another date.`
              : "Please choose another date."}
          </p>
        </div>
      ) : (
        <>
          {/* Period selector */}
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-neutral-100 p-1">
            {PERIODS.map((period) => {
              const count =
                groupedAvailableTimeSlots[period.id]?.length || 0;

              const selected = activePeriod === period.id;

              const disabled = count === 0;

              return (
                <button
                  key={period.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setActivePeriod(period.id);

                    setShowMoreTimes(false);
                  }}
                  className={`rounded-lg px-2 py-2.5 text-center transition ${selected ? "bg-white shadow-sm" : "hover:bg-white/70"} ${disabled ? "cursor-not-allowed opacity-35" : ""}`}
                >
                  <span
                    className={`block text-xs font-semibold ${selected ? "text-neutral-900" : "text-neutral-600"}`}
                  >
                    {period.label}
                  </span>

                  <span className="mt-0.5 block text-[9px] text-neutral-400">
                    {count > 0 ? `${count} slots` : "Unavailable"}
                  </span>
                </button>
              );
            })}
          </div>

          {currentPeriodSlots.length === 0 ? (
            <div className="mt-4 rounded-xl bg-neutral-50 px-4 py-5 text-center text-sm text-neutral-500">
              No times available in the {activePeriod.toLowerCase()}.
            </div>
          ) : availablePeriodSlots.length === 0 ? (
            <div className="mt-4 rounded-xl bg-neutral-50 px-4 py-5 text-center text-sm text-neutral-500">
              All {activePeriod.toLowerCase()} times are booked. Please
              pick another time
              {resources.length > 1 ? ` or ${resourceNoun}` : ""}.
            </div>
          ) : (
            <>
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold text-neutral-700">
                    Available times
                  </p>

                  <p className="text-[11px] text-neutral-400">
                    {availablePeriodSlots.length} options
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {visibleTimeSlots.map((slot) => {
                    const {
                      available,
                      remaining,
                      capacity: slotCapacity,
                    } = getSlotStatus(slot);

                    const unavailable = !available;
                    const selected = time === slot;

                    /*
                     * With several tables/rooms, tell the guest how
                     * many are actually left instead of a flat
                     * "Available".
                     */
                    const scarcity =
                      !unavailable && slotCapacity > 1
                        ? remaining === 1
                          ? "Last one left"
                          : `${remaining} left`
                        : null;

                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={unavailable || availabilityLoading}
                        onClick={() => selectTime(slot)}
                        className={`relative rounded-xl border px-2 py-2.5 text-sm font-medium transition ${unavailable ? "cursor-not-allowed border-neutral-200 bg-neutral-100 text-neutral-300" : selected ? "text-white shadow-sm" : "bg-white text-neutral-700 hover:bg-neutral-50"}`}
                        style={
                          unavailable
                            ? undefined
                            : {
                                borderColor: getReadableTextColor(
                                  t.primaryColor || "#111827",
                                ),
                                ...(selected
                                  ? {
                                      backgroundColor:
                                        getReadableTextColor(
                                          t.primaryColor || "#111827",
                                        ),
                                    }
                                  : {}),
                              }
                        }
                      >
                        <span className="block">
                          {formatTime(slot)}
                        </span>

                        <span
                          className={`mt-0.5 block text-[9px] ${unavailable ? "text-neutral-400" : selected ? "text-white/70" : ""}`}
                          style={
                            !unavailable && !selected
                              ? {
                                  color: getReadableTextColor(
                                    t.primaryColor || "#111827",
                                  ),
                                }
                              : undefined
                          }
                        >
                          {unavailable
                            ? "Not available"
                            : scarcity || "Available"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {currentPeriodSlots.length > 9 && (
                <button
                  type="button"
                  onClick={() =>
                    setShowMoreTimes((current) => !current)
                  }
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-neutral-300 px-3 py-2.5 text-xs font-semibold text-neutral-600 transition hover:bg-neutral-50"
                >
                  {showMoreTimes
                    ? "Show fewer times"
                    : `More ${activePeriod.toLowerCase()} times`}

                  <ChevronDown
                    size={14}
                    className={`transition ${showMoreTimes ? "rotate-180" : ""}`}
                  />
                </button>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
