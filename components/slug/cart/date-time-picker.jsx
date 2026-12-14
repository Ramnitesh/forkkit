"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Check,
} from "lucide-react";
import { getDayShifts, getDayKey, WEEK_DAYS } from "@/lib/business/business-hours";
import { Label } from "@/components/ui/label";

const DAY_LABELS = Object.fromEntries(
  WEEK_DAYS.map(({ key, label }) => [key, label]),
);

export function SimpleDateTimePicker({
  value,
  businessHours,
  stepMinutes = 15,
  onChange,
  isSalon = false,
}) {
  const [date, setDate] = useState(value?.split("T")[0] || "");
  const [time, setTime] = useState(
    value?.includes("T") ? value.split("T")[1] : "",
  );

  const [showCalendar, setShowCalendar] = useState(false);
  const [showTimes, setShowTimes] = useState(false);

  const [calendarPosition, setCalendarPosition] = useState("below");
  const [timePosition, setTimePosition] = useState("below");

  const calendarRef = useRef(null);
  const timeRef = useRef(null);

  const today = new Date();

  const todayString = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");

  const selectedDate = date ? new Date(`${date}T00:00:00`) : null;

  const [viewDate, setViewDate] = useState(selectedDate || new Date());

  useEffect(() => {
    if (!value) return;

    const nextDate = value.split("T")[0];
    const nextTime = value.includes("T") ? value.split("T")[1] : "";

    setDate(nextDate);
    setTime(nextTime);

    if (nextDate) {
      setViewDate(new Date(`${nextDate}T00:00:00`));
    }
  }, [value]);

  /* =======================================================
     OUTSIDE CLICK
  ======================================================= */

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (calendarRef.current && !calendarRef.current.contains(event.target)) {
        setShowCalendar(false);
      }

      if (timeRef.current && !timeRef.current.contains(event.target)) {
        setShowTimes(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  /* =======================================================
     POPUP POSITIONING
  ======================================================= */

  const calculatePopupPosition = (ref, popupHeight) => {
    if (!ref?.current || typeof window === "undefined") {
      return "below";
    }

    const rect = ref.current.getBoundingClientRect();

    const spaceAbove = rect.top;
    const spaceBelow = window.innerHeight - rect.bottom;

    /*
     * Add a little safety margin so the popup does not touch
     * the very edge of the viewport.
     */
    const safetySpace = 16;

    /*
     * Prefer below when there is enough room.
     *
     * If there isn't enough room below but there is enough
     * room above, open above.
     *
     * Otherwise choose whichever side has more space.
     */
    if (spaceBelow >= popupHeight + safetySpace) {
      return "below";
    }

    if (spaceAbove >= popupHeight + safetySpace) {
      return "above";
    }

    return spaceAbove > spaceBelow ? "above" : "below";
  };

  const openCalendar = () => {
    const position = calculatePopupPosition(calendarRef, 380);

    setCalendarPosition(position);
    setShowCalendar((prev) => !prev);
    setShowTimes(false);
  };

  const openTimes = () => {
    if (!date) return;

    const position = calculatePopupPosition(timeRef, 330);

    setTimePosition(position);
    setShowTimes((prev) => !prev);
    setShowCalendar(false);
  };

  /*
   * Recalculate when the viewport changes.
   * This helps with mobile browser address bars and rotation.
   */
  useEffect(() => {
    if (!showCalendar && !showTimes) return;

    const updatePosition = () => {
      if (showCalendar) {
        setCalendarPosition(calculatePopupPosition(calendarRef, 380));
      }

      if (showTimes) {
        setTimePosition(calculatePopupPosition(timeRef, 330));
      }
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [showCalendar, showTimes]);

  /* =======================================================
     FORMATTERS
  ======================================================= */

  const formatDate = (dateValue) => {
    if (!dateValue) return "Select date";

    return new Date(`${dateValue}T00:00:00`).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const formatTime = (timeValue) => {
    if (!timeValue) return "Select time";

    const [hours, minutes] = timeValue.split(":").map(Number);

    const period = hours >= 12 ? "PM" : "AM";
    const displayHour = hours % 12 || 12;

    return `${displayHour}:${String(minutes).padStart(2, "0")} ${period}`;
  };

  const toMinutes = (timeValue) => {
    const [hours, minutes] = String(timeValue || "00:00")
      .split(":")
      .map(Number);

    return hours * 60 + minutes;
  };

  /* =======================================================
     TIME SLOTS
  ======================================================= */

  /*
   * Resolve the shifts for the selected date from per-day business hours
   * (main shift split around an optional break, plus an optional second
   * shift). Closed days get no slots.
   */
  const dayShifts = useMemo(
    () => getDayShifts(businessHours, date || todayString),
    [businessHours, date, todayString],
  );

  const slots = [];

  if (dayShifts.length) {
    for (const shift of dayShifts) {
      const startMinutes = toMinutes(shift.open);
      const endMinutes = toMinutes(shift.close);

      for (
        let current = startMinutes;
        current < endMinutes;
        current += stepMinutes
      ) {
        const hours = Math.floor(current / 60);
        const minutes = current % 60;

        slots.push(
          `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`,
        );
      }
    }

    slots.sort();
  }

  const availableSlots =
    date === todayString
      ? slots.filter((slot) => {
          const now = new Date();

          const currentMinutes =
            now.getHours() * 60 +
            Math.ceil(now.getMinutes() / stepMinutes) * stepMinutes;

          return toMinutes(slot) >= currentMinutes;
        })
      : slots;

  /*
   * True when the picked date is explicitly marked closed - drives the
   * closed-store message in the time popup.
   */
  const isClosedDaySelected = useMemo(() => {
    if (!date || !businessHours) return false;

    const day = businessHours[getDayKey(date)];

    return Boolean(day && typeof day === "object" && day.closed === true);
  }, [date, businessHours]);

  /* =======================================================
     DATE SELECTION
  ======================================================= */

  const handleSelectDate = (selected) => {
    const year = selected.getFullYear();

    const month = String(selected.getMonth() + 1).padStart(2, "0");

    const day = String(selected.getDate()).padStart(2, "0");

    const newDate = `${year}-${month}-${day}`;

    setDate(newDate);
    setShowCalendar(false);

    if (time) {
      onChange(`${newDate}T${time}`);
    } else {
      onChange(newDate);
    }
  };

  /* =======================================================
     TIME SELECTION
  ======================================================= */

  const handleSelectTime = (selectedTime) => {
    setTime(selectedTime);
    setShowTimes(false);

    if (date) {
      onChange(`${date}T${selectedTime}`);
    }
  };

  /* =======================================================
     CALENDAR
  ======================================================= */

  const monthStart = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);

  const monthEnd = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 0);

  const startDay = monthStart.getDay();
  const daysInMonth = monthEnd.getDate();

  const calendarDays = [];

  for (let i = 0; i < startDay; i++) {
    calendarDays.push(null);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    calendarDays.push(
      new Date(viewDate.getFullYear(), viewDate.getMonth(), day),
    );
  }

  const isSameDay = (a, b) => {
    if (!a || !b) return false;

    return (
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()
    );
  };

  const canGoPrevious =
    viewDate.getFullYear() > today.getFullYear() ||
    (viewDate.getFullYear() === today.getFullYear() &&
      viewDate.getMonth() > today.getMonth());

  const changeMonth = (offset) => {
    setViewDate(
      new Date(viewDate.getFullYear(), viewDate.getMonth() + offset, 1),
    );
  };

  return (
    <div className="sm:col-span-2">
      <Label>
        {isSalon ? "Appointment date & time" : "Scheduled date & time"}
      </Label>

      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        {/* =================================================
            DATE
        ================================================= */}

        <div ref={calendarRef} className="relative">
          <button
            type="button"
            onClick={openCalendar}
            className={`flex h-14 w-full items-center rounded-xl border px-4 text-left transition-all ${
              showCalendar
                ? "border-primary bg-background ring-4 ring-primary/10"
                : "border-input bg-background hover:bg-secondary/50"
            }`}
          >
            <div className="mr-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100">
              <CalendarDays className="h-4 w-4 text-neutral-700" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                Date
              </div>

              <div
                className={`mt-0.5 text-sm font-bold ${date ? "text-neutral-900" : "text-neutral-400"}`}
              >
                {formatDate(date)}
              </div>
            </div>

            <ChevronDown
              className={`h-4 w-4 text-neutral-400 transition-transform ${showCalendar ? "rotate-180" : ""}`}
            />
          </button>

          {showCalendar && (
            <div
              className={`absolute left-0 z-50 w-[calc(100vw-32px)] max-w-[360px] rounded-2xl border border-neutral-200 bg-white p-4 shadow-2xl ${calendarPosition === "above" ? "bottom-full mb-2" : "top-full mt-2"}`}
            >
              {/* Calendar header */}
              <div className="mb-2 flex items-center justify-between">
                <button
                  type="button"
                  disabled={!canGoPrevious}
                  onClick={() => changeMonth(-1)}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${canGoPrevious ? "hover:bg-neutral-100" : "cursor-not-allowed text-neutral-300"}`}
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                <div className="text-sm font-black text-neutral-900">
                  {viewDate.toLocaleDateString("en-IN", {
                    month: "long",
                    year: "numeric",
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => changeMonth(1)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-neutral-100"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>

              {/* Week names */}
              <div className="mb-2 grid grid-cols-7">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                  (day) => (
                    <div
                      key={day}
                      className="py-2 text-center text-[10px] font-bold uppercase text-neutral-400"
                    >
                      {day}
                    </div>
                  ),
                )}
              </div>

              {/* Calendar dates */}
              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((calendarDate, index) => {
                  if (!calendarDate) {
                    return <div key={`empty-${index}`} />;
                  }

                  const dateOnly = new Date(
                    calendarDate.getFullYear(),
                    calendarDate.getMonth(),
                    calendarDate.getDate(),
                  );

                  const todayOnly = new Date(
                    today.getFullYear(),
                    today.getMonth(),
                    today.getDate(),
                  );

                  const isPast = dateOnly.getTime() < todayOnly.getTime();

                  const selected = isSameDay(calendarDate, selectedDate);

                  const isToday = isSameDay(calendarDate, today);

                  /*
                   * Days the store is closed can't be picked. "todayString"
                   * keeps the picker stable across renders.
                   */
                  const dateKey = [
                    calendarDate.getFullYear(),
                    String(calendarDate.getMonth() + 1).padStart(2, "0"),
                    String(calendarDate.getDate()).padStart(2, "0"),
                  ].join("-");

                  const isClosedDay = !getDayShifts(businessHours, dateKey)
                    .length;

                  const disabled = isPast || isClosedDay;

                  return (
                    <button
                      key={calendarDate.toISOString()}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleSelectDate(calendarDate)}
                      className={`relative flex aspect-square items-center justify-center rounded-xl text-sm font-semibold transition-all ${
                        selected
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : isToday
                            ? "bg-secondary text-secondary-foreground"
                            : disabled
                              ? "cursor-not-allowed text-muted-foreground/40"
                              : "text-foreground hover:bg-secondary/80"
                      }`}
                    >
                      {calendarDate.getDate()}

                      {isToday && !selected && (
                        <span className="absolute bottom-1 h-1 w-1 rounded-full bg-neutral-500" />
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setViewDate(new Date());
                  handleSelectDate(new Date());
                }}
                className="mt-4 w-full rounded-xl border border-neutral-200 py-2.5 text-xs font-bold text-neutral-700 transition hover:bg-neutral-50"
              >
                Today
              </button>
            </div>
          )}
        </div>

        {/* =================================================
            TIME
        ================================================= */}

        <div ref={timeRef} className="relative">
          <button
            type="button"
            disabled={!date}
            onClick={openTimes}
            className={`flex h-14 w-full items-center rounded-xl border px-4 text-left transition-all ${
              showTimes
                ? "border-primary bg-background ring-4 ring-primary/10"
                : "border-input bg-background hover:bg-secondary/50"
            } ${!date ? "cursor-not-allowed opacity-50" : ""}`}
          >
            <div className="mr-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100">
              <Clock3 className="h-4 w-4 text-neutral-700" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                Time
              </div>

              <div
                className={`mt-0.5 text-sm font-bold ${time ? "text-neutral-900" : "text-neutral-400"}`}
              >
                {formatTime(time)}
              </div>
            </div>

            <ChevronDown
              className={`h-4 w-4 text-neutral-400 transition-transform ${showTimes ? "rotate-180" : ""}`}
            />
          </button>

          {showTimes && (
            <div
              className={`absolute left-0 z-50 w-full overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl ${timePosition === "above" ? "bottom-full mb-2" : "top-full mt-2"}`}
            >
              <div className="border-b px-4 py-3">
                <div className="text-sm font-bold text-neutral-900">
                  Select a time
                </div>

                <div className="mt-0.5 text-xs text-neutral-400">
                  Available during business hours
                </div>
              </div>

              <div className="max-h-[min(18rem,60vh)] overflow-y-auto p-2">
                <div className="grid grid-cols-2 gap-1">
                  {availableSlots.map((slot) => {
                    const selected = time === slot;

                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => handleSelectTime(slot)}
                        className={`flex items-center justify-between rounded-xl px-3 py-3 text-sm font-semibold transition ${
                          selected
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "text-foreground hover:bg-secondary/80"
                        }`}
                      >
                        {formatTime(slot)}

                        {selected && <Check className="h-4 w-4" />}
                      </button>
                    );
                  })}
                </div>

                {!availableSlots.length && (
                  <div className="px-4 py-8 text-center">
                    <Clock3 className="mx-auto h-6 w-6 text-neutral-300" />

                    <p className="mt-2 text-sm font-medium text-neutral-500">
                      {isClosedDaySelected
                        ? "Store is closed on this day"
                        : "No time slots available"}
                    </p>

                    <p className="mt-1 text-xs text-neutral-400">
                      {isClosedDaySelected
                        ? `We're closed every ${DAY_LABELS[getDayKey(date)] || "this day"}. Please pick another date.`
                        : "Please select another date"}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
