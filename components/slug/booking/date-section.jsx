"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { getReadableTextColor, getReadableColor } from "@/lib/utils";
import { getDayShifts } from "@/lib/business/business-hours";
import {
  formatTime,
  getDateLabel,
  formatDateNumber,
  formatDateMonth,
  formatMonthYear,
  getLocalDateString,
} from "./date-utils";

export function DateSection({
  config,
  stayTimes,
  setShowDatePicker,
  t,
  moveDateWindow,
  canGoPreviousDates,
  visibleDates,
  date,
  selectDate,
  canGoNextDates,
  showDatePicker,
  canGoPreviousCalendarMonth,
  moveCalendarMonth,
  calendarMonth,
  canGoNextCalendarMonth,
  calendarDays,
  today,
  bookingDates,
  handleCalendarDateSelect,
  setCalendarMonth,
}) {
  return (
    <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-neutral-900">
            {config.stay ? "Check-in date" : "Choose date"}
          </h2>

          <p className="mt-0.5 text-xs text-neutral-500">
            {config.stay
              ? `Pick the day you arrive (check-in ${formatTime(stayTimes.checkIn)})`
              : "Select a convenient day"}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowDatePicker((prev) => !prev)}
        >
          <CalendarDays
            size={19}
            style={{ color: getReadableTextColor(t.primaryColor) }}
          />
        </button>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => moveDateWindow(-1)}
          disabled={!canGoPreviousDates}
          className="flex h-10 w-8 shrink-0 items-center justify-center rounded-xl border border-neutral-200 text-neutral-600 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-30"
          aria-label="Previous dates"
        >
          <ChevronLeft size={17} />
        </button>

        <div className="grid flex-1 grid-cols-5 gap-1.5 sm:gap-2">
          {visibleDates.map((dateItem) => {
            const selected = dateItem === date;

            return (
              <button
                key={dateItem}
                type="button"
                onClick={() => selectDate(dateItem)}
                className={`relative flex min-w-0 flex-col items-center rounded-xl border px-1 py-2.5 transition ${selected ? "border-transparent text-white shadow-sm" : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"}`}
                style={
                  selected
                    ? {
                        backgroundColor: getReadableTextColor(
                          t.primaryColor || "#111827",
                        ),
                      }
                    : undefined
                }
              >
                <span
                  className={`text-[10px] font-medium ${selected ? "text-white/80" : "text-neutral-400"}`}
                >
                  {getDateLabel(dateItem)}
                </span>

                <span className="mt-0.5 text-lg font-bold leading-tight">
                  {formatDateNumber(dateItem)}
                </span>

                <span
                  className={`text-[10px] ${selected ? "text-white/80" : "text-neutral-400"}`}
                >
                  {formatDateMonth(dateItem)}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => moveDateWindow(1)}
          disabled={!canGoNextDates}
          className="flex h-10 w-8 shrink-0 items-center justify-center rounded-xl border border-neutral-200 text-neutral-600 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-30"
          aria-label="Next dates"
        >
          <ChevronRight size={17} />
        </button>
      </div>

      {/* Custom date picker */}
      <div className="relative mt-3">
        {showDatePicker && (
          <div className="absolute left-0 right-0 z-50 mt-2 rounded-2xl border border-neutral-200 bg-white p-4 shadow-xl">
            {/* Calendar header */}
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                disabled={!canGoPreviousCalendarMonth}
                onClick={() => moveCalendarMonth(-1)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-neutral-200 text-neutral-600 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-25"
                aria-label="Previous month"
              >
                <ChevronLeft size={17} />
              </button>

              <div className="text-center">
                <p className="text-sm font-bold text-neutral-900">
                  {formatMonthYear(calendarMonth)}
                </p>

                <p className="mt-0.5 text-[10px] text-neutral-400">
                  Select a date
                </p>
              </div>

              <button
                type="button"
                disabled={!canGoNextCalendarMonth}
                onClick={() => moveCalendarMonth(1)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-neutral-200 text-neutral-600 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-25"
                aria-label="Next month"
              >
                <ChevronRight size={17} />
              </button>
            </div>

            {/* Weekdays */}
            <div className="mb-2 grid grid-cols-7">
              {["M", "T", "W", "T", "F", "S", "S"].map((day, index) => (
                <div
                  key={`${day}-${index}`}
                  className="py-1 text-center text-[10px] font-semibold text-neutral-400"
                >
                  {day}
                </div>
              ))}
            </div>

            {/* Calendar days */}
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((day, index) => {
                if (!day) {
                  return <div key={`empty-${index}`} className="h-10" />;
                }

                const dayString = getLocalDateString(day);

                const isPast = dayString < today;

                const isSelected = dayString === date;

                const isToday = dayString === today;

                const isAvailable =
                  bookingDates.includes(dayString) &&
                  getDayShifts(t?.businessHours, dayString).length > 0;

                const disabled = isPast || !isAvailable;

                return (
                  <button
                    key={dayString}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleCalendarDateSelect(day)}
                    className={`relative flex h-10 items-center justify-center rounded-xl text-xs font-semibold transition ${disabled ? "cursor-not-allowed text-neutral-200" : isSelected ? "text-white shadow-sm" : "text-neutral-700 hover:bg-neutral-100"}`}
                    style={
                      isSelected
                        ? {
                            backgroundColor: t.primaryColor || "#111827",
                            color: getReadableColor(
                              t.primaryColor || "#111827",
                            ),
                          }
                        : undefined
                    }
                  >
                    {day.getDate()}

                    {isToday && !isSelected && (
                      <span
                        className="absolute bottom-1 h-1 w-1 rounded-full"
                        style={{
                          backgroundColor: getReadableTextColor(
                            t.primaryColor || "#111827",
                          ),
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Calendar actions */}
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-neutral-100 pt-3">
              <button
                type="button"
                disabled={date === today}
                onClick={() => {
                  selectDate(today);

                  setShowDatePicker(false);

                  setCalendarMonth(
                    new Date(
                      new Date().getFullYear(),
                      new Date().getMonth(),
                      1,
                    ),
                  );
                }}
                className="rounded-xl py-2 text-xs font-semibold transition hover:bg-neutral-50 disabled:text-neutral-300"
                style={
                  date !== today
                    ? {
                        color: getReadableTextColor(
                          t.primaryColor || "#111827",
                        ),
                      }
                    : undefined
                }
              >
                Go to Today
              </button>

              <button
                type="button"
                onClick={() => setShowDatePicker(false)}
                className="rounded-xl py-2 text-xs font-semibold text-neutral-500 transition hover:bg-neutral-50 hover:text-neutral-800"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
