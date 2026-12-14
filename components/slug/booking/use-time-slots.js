"use client";

import { useMemo, useEffect } from "react";
import { getDayShifts, getDayKey } from "@/lib/business/business-hours";
import { timeToMinutes, minutesToTime, getTimeSlotGroup } from "./date-utils";
import { PERIODS } from "./config";

export function useTimeSlots({
  t,
  date,
  today,
  slotAvailability,
  bookedSlots,
  time,
  availabilityLoading,
  setTime,
  setTimeConfirmed,
  activePeriod,
  setActivePeriod,
  showMoreTimes,
}) {
  /*
   * Bookable shifts for the selected date, resolved from per-day hours
   * (main shift split around an optional break, plus an optional second
   * shift). Closed days yield no shifts and therefore no slots.
   */
  const selectedDayShifts = useMemo(
    () => getDayShifts(t?.businessHours, date || today),
    [t?.businessHours, date, today],
  );

  /*
   * True when the selected date is explicitly marked closed (vs simply
   * having no slots left today). Drives the closed-day message.
   */
  const isDayClosed = useMemo(() => {
    if (!date || !t?.businessHours) return false;

    const day = t.businessHours[getDayKey(date)];

    return Boolean(day && typeof day === "object" && day.closed === true);
  }, [date, t?.businessHours]);

  const closedDayKey = date ? getDayKey(date) : null;

  /*
   * Slots are spaced by the tenant's average preparation/service time
   * (prepTimeMins) - clamped to a sane 15–120 minute window.
   */
  const slotStep = Math.min(120, Math.max(15, Number(t.prepTimeMins) || 15));

  /*
   * Generate time slots across every shift of the selected day.
   */
  const timeSlots = useMemo(() => {
    if (!date) return [];

    /*
     * For today, hide past slots.
     */
    let minimumMinutes = 0;

    if (date === today) {
      const now = new Date();

      const currentMinutes = now.getHours() * 60 + now.getMinutes();

      minimumMinutes = Math.ceil(currentMinutes / slotStep) * slotStep;
    }

    const slots = [];

    for (const shift of selectedDayShifts) {
      const openMinutes = timeToMinutes(shift.open);

      const closeMinutes = timeToMinutes(shift.close);

      /*
       * Last appointment can start `slotStep` minutes before closing.
       */
      const lastSlot = closeMinutes - slotStep;

      for (
        let minutes = Math.max(openMinutes, minimumMinutes);
        minutes <= lastSlot;
        minutes += slotStep
      ) {
        slots.push(minutesToTime(minutes));
      }
    }

    return slots;
  }, [date, today, slotStep, selectedDayShifts]);

  /*
   * Group slots by time period.
   */
  const groupedTimeSlots = useMemo(() => {
    return {
      Morning: timeSlots.filter((slot) => getTimeSlotGroup(slot) === "Morning"),

      Afternoon: timeSlots.filter(
        (slot) => getTimeSlotGroup(slot) === "Afternoon",
      ),

      Evening: timeSlots.filter((slot) => getTimeSlotGroup(slot) === "Evening"),
    };
  }, [timeSlots]);

  /*
   * Per-slot state: whether it's still bookable, plus how much of the
   * resource pool is left.
   *
   * A tenant with several tables keeps every slot open until all of them
   * are taken, so `booked` alone must not close the slot - only
   * `remaining === 0` does.
   */
  function getSlotStatus(slot) {
    const info = slotAvailability[slot];

    if (info) {
      return {
        available: info.available !== false,

        remaining: Number(info.remaining ?? 0),

        capacity: Number(info.capacity ?? 1),
      };
    }

    /* Older/partial payloads: fall back to the flat taken-slot list. */
    return {
      available: !bookedSlots.includes(slot),

      remaining: 0,

      capacity: 1,
    };
  }

  /*
   * Slots still bookable - drives the per-period counts and the
   * "nothing left in this period" message.
   */
  const availableTimeSlots = useMemo(() => {
    return timeSlots.filter((slot) => getSlotStatus(slot).available);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeSlots, slotAvailability, bookedSlots]);

  /*
   * Same grouping as `groupedTimeSlots`, restricted to still-bookable
   * slots.
   */
  const groupedAvailableTimeSlots = useMemo(() => {
    return {
      Morning: availableTimeSlots.filter(
        (slot) => getTimeSlotGroup(slot) === "Morning",
      ),

      Afternoon: availableTimeSlots.filter(
        (slot) => getTimeSlotGroup(slot) === "Afternoon",
      ),

      Evening: availableTimeSlots.filter(
        (slot) => getTimeSlotGroup(slot) === "Evening",
      ),
    };
  }, [availableTimeSlots]);

  /*
   * Drop a chosen time that a fresh availability result just closed - this
   * is what happens when the guest switches to a table that's already
   * booked at that time.
   */
  useEffect(() => {
    if (!time || availabilityLoading) return;

    if (getSlotStatus(time).available) return;

    setTime("");
    setTimeConfirmed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slotAvailability, bookedSlots, availabilityLoading]);

  /*
   * Automatically switch to an available period.
   */
  useEffect(() => {
    if (!timeSlots.length) return;

    const currentPeriodSlots = groupedTimeSlots[activePeriod] || [];

    if (currentPeriodSlots.length > 0) return;

    const firstAvailablePeriod = PERIODS.find(
      (period) => groupedTimeSlots[period.id]?.length > 0,
    );

    if (firstAvailablePeriod) {
      setActivePeriod(firstAvailablePeriod.id);
    }
  }, [timeSlots, groupedTimeSlots, activePeriod]);

  /*
   * Keep period synchronized with selected time.
   */
  useEffect(() => {
    if (!time) return;

    setActivePeriod(getTimeSlotGroup(time));
  }, [time]);

  const currentPeriodSlots = groupedTimeSlots[activePeriod] || [];

  /*
   * Still-bookable slots in the active period. The full list still renders
   * (taken times greyed out), but a period with nothing left is called out.
   */
  const availablePeriodSlots = groupedAvailableTimeSlots[activePeriod] || [];

  /*
   * Don't show a huge list of 15-minute slots.
   *
   * First 9 slots are shown.
   * User can expand the selected period.
   *
   * Bookable times are listed first so the collapsed view never opens on
   * a wall of already-taken slots.
   */
  const visibleTimeSlots = useMemo(() => {
    if (showMoreTimes) return currentPeriodSlots;

    const open = currentPeriodSlots.filter(
      (slot) => getSlotStatus(slot).available,
    );

    /* Enough bookable times already - no need to pad with taken ones. */
    if (open.length >= 9) return open.slice(0, 9);

    const taken = currentPeriodSlots.filter(
      (slot) => !getSlotStatus(slot).available,
    );

    return [...open, ...taken].slice(0, 9);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPeriodSlots, showMoreTimes, slotAvailability, bookedSlots]);

  return {
    isDayClosed,
    closedDayKey,
    slotStep,
    timeSlots,
    getSlotStatus,
    groupedAvailableTimeSlots,
    currentPeriodSlots,
    availablePeriodSlots,
    visibleTimeSlots,
  };
}
