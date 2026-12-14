"use client";

import { useMemo } from "react";
import { getMonthDays, parseLocalDate, getLocalDateString } from "./date-utils";

export function useBookingCalendar({
  bookingDates,
  dateWindowStart,
  calendarMonth,
  setDate,
  setTime,
  setTimeConfirmed,
  setShowMoreTimes,
  setCalendarMonth,
  setDateWindowStart,
  today,
  setShowDatePicker,
}) {
  const visibleDates = bookingDates.slice(dateWindowStart, dateWindowStart + 5);

  const canGoPreviousDates = dateWindowStart > 0;

  const canGoNextDates = dateWindowStart + 5 < bookingDates.length;

  /*
   * Custom calendar month dates.
   */
  const calendarDays = useMemo(
    () => getMonthDays(calendarMonth),
    [calendarMonth],
  );

  const calendarMonthFirstDate = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth(),
    1,
  );

  const calendarMonthLastDate = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth() + 1,
    0,
  );

  const minimumCalendarMonth = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1,
  );

  const maximumBookingDate = parseLocalDate(
    bookingDates[bookingDates.length - 1],
  );

  const maximumCalendarMonth = new Date(
    maximumBookingDate.getFullYear(),
    maximumBookingDate.getMonth(),
    1,
  );

  const canGoPreviousCalendarMonth =
    calendarMonthFirstDate > minimumCalendarMonth;

  const canGoNextCalendarMonth = calendarMonthFirstDate < maximumCalendarMonth;

  function selectDate(selectedDate) {
    setDate(selectedDate);
    setTime("");
    setTimeConfirmed(false);
    setShowMoreTimes(false);

    setCalendarMonth(new Date(`${selectedDate}T00:00:00`));
  }

  function selectTime(selectedTime) {
    setTime(selectedTime);
    setTimeConfirmed(true);
    setShowMoreTimes(false);
  }

  function moveDateWindow(direction) {
    setDateWindowStart((current) => {
      const next = current + direction * 5;

      return Math.min(Math.max(next, 0), Math.max(bookingDates.length - 5, 0));
    });
  }

  function handleCalendarDateSelect(day) {
    if (!day) return;

    const selectedDate = getLocalDateString(day);

    if (selectedDate < today) return;

    if (!bookingDates.includes(selectedDate)) {
      return;
    }

    selectDate(selectedDate);
    setShowDatePicker(false);
  }

  function moveCalendarMonth(direction) {
    setCalendarMonth((current) => {
      const next = new Date(current);

      next.setMonth(next.getMonth() + direction);

      return next;
    });
  }

  return {
    visibleDates,
    canGoPreviousDates,
    canGoNextDates,
    calendarDays,
    canGoPreviousCalendarMonth,
    canGoNextCalendarMonth,
    selectDate,
    selectTime,
    moveDateWindow,
    handleCalendarDateSelect,
    moveCalendarMonth,
  };
}
