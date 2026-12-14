"use client";

import { useState, useEffect } from "react";
import { getStoredCustomer } from "@/lib/auth/customer-session";

/* Keeps a half-filled form across reloads. */
export function useBookingDraft({
  slug,
  setName,
  setPhone,
  setDate,
  setCheckOut,
  setTime,
  setTimeConfirmed,
  requestedGuests,
  setGuests,
  requestedRoomId,
  applyResourceSelection,
  setAddress,
  setNotes,
  setActivePeriod,
  setCalendarMonth,
  placed,
  name,
  phone,
  date,
  checkOut,
  time,
  guests,
  selectedResourceIds,
  selectedResourceQuantities,
  address,
  notes,
  activePeriod,
}) {
  const [formLoaded, setFormLoaded] = useState(false);

  const storageKey = `indocia-booking-form-${slug}`;

  /*
   * Restore incomplete booking form.
   */
  useEffect(() => {
    if (!slug) {
      setFormLoaded(true);
      return;
    }

    try {
      const saved = sessionStorage.getItem(storageKey);

      if (saved) {
        const parsed = JSON.parse(saved);

        /*
         * The draft does not overwrite the identity of a linked customer.
         *
         * Restoring it here would put back a number the verified token does
         * not carry, and the booking would be refused as phone_mismatch -
         * signed in and still unable to book, for a reason that looks like an
         * application bug. The link effect sets these too, and since it is
         * declared above this one its state lands last.
         */
        const linked = getStoredCustomer(slug)?.customer;

        if (parsed.name !== undefined && !linked?.phone) {
          setName(parsed.name);
        }

        if (parsed.phone !== undefined && !linked?.phone) {
          setPhone(parsed.phone);
        }

        if (parsed.date !== undefined) {
          setDate(parsed.date);
        }

        if (parsed.checkOut !== undefined) {
          setCheckOut(parsed.checkOut);
        }

        if (parsed.time !== undefined) {
          setTime(parsed.time);

          if (parsed.time) {
            setTimeConfirmed(true);
          }
        }

        if (parsed.guests !== undefined && !requestedGuests) {
          setGuests(parsed.guests);
        }

        if (
          (parsed.selectedResourceQuantities ||
            Array.isArray(parsed.selectedResourceIds)) &&
          !requestedRoomId
        ) {
          applyResourceSelection(
            parsed.selectedResourceQuantities || parsed.selectedResourceIds,
          );
        }

        if (parsed.address !== undefined) {
          setAddress(parsed.address);
        }

        if (parsed.notes !== undefined) {
          setNotes(parsed.notes);
        }

        if (parsed.activePeriod !== undefined) {
          setActivePeriod(parsed.activePeriod);
        }

        if (parsed.date) {
          setCalendarMonth(new Date(`${parsed.date}T00:00:00`));
        }
      }
    } catch {
      // Ignore invalid session data.
    }

    setFormLoaded(true);
  }, [
    applyResourceSelection,
    slug,
    storageKey,
    requestedGuests,
    requestedRoomId,
  ]);

  /*
   * Save incomplete booking form, so a half-filled one survives a reload or a
   * trip to the menu to look at something else.
   *
   * Stopped once the booking exists - `clearSavedForm` removes the key at that
   * point, and this effect would otherwise write the form straight back on the
   * next render, handing the next visit a booking that has already happened.
   */
  useEffect(() => {
    if (!formLoaded || !slug || placed) return;

    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({
          name,
          phone,
          date,
          checkOut,
          time,
          guests,
          selectedResourceIds,
          selectedResourceQuantities,
          address,
          notes,
          activePeriod,
        }),
      );
    } catch {
      // Ignore storage errors.
    }
  }, [
    formLoaded,
    slug,
    placed,
    storageKey,
    name,
    phone,
    date,
    checkOut,
    time,
    guests,
    selectedResourceIds,
    selectedResourceQuantities,
    address,
    notes,
    activePeriod,
  ]);

  function clearSavedForm() {
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      // Ignore storage errors.
    }
  }

  return { clearSavedForm };
}
