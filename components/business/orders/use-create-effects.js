"use client";

import { useEffect } from "react";
import { fromLocalValue } from "./format";

/* Searching customers and checking availability while creating. */
export function useCreateEffects({
  customerPickerOpen,
  customerQuery,
  setCustomerResults,
  setCustomerSearching,
  createStaffId,
  createForm,
  staffList,
  setCreateAvailability,
  setAvailabilityChecking,
}) {
  // Debounced customer directory search (used by create + edit pickers).
  useEffect(() => {
    if (!customerPickerOpen || String(customerQuery).trim().length < 2) {
      setCustomerResults([]);
      return;
    }

    let cancelled = false;

    setCustomerSearching(true);

    const timer = setTimeout(async () => {
      try {
        const token = localStorage.getItem("indocia-token");

        const res = await fetch(
          `/api/business/customers?q=${encodeURIComponent(customerQuery.trim())}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );

        const data = await res.json();

        if (!cancelled) setCustomerResults(data.customers || []);
      } catch (error) {
        console.error("Customer search error:", error);
        if (!cancelled) setCustomerResults([]);
      } finally {
        if (!cancelled) setCustomerSearching(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [customerQuery, customerPickerOpen]);

  // Advisory staff-availability check for the CREATE form.
  useEffect(() => {
    if (
      !createStaffId ||
      !createForm.scheduledAt ||
      /*
       * Advisory only against the roster the tenant actually has. The
       * owner - the default assignee while there is no staff yet, see
       * lib/bookings/assign-staff.js - and anyone who has since left the team are
       * not on that roster, so the check could only ever come back "No
       * shift covers this time": noise on every record of a new business
       * that has no shifts to be covered by.
       */
      !staffList.some((member) => member.id === createStaffId)
    ) {
      setCreateAvailability(null);
      return;
    }

    let cancelled = false;

    setAvailabilityChecking(true);

    const check = async () => {
      try {
        const token = localStorage.getItem("indocia-token");

        const from = fromLocalValue(createForm.scheduledAt);

        const start = new Date(from);

        const end = new Date(start.getTime() + 60 * 60 * 1000);

        const res = await fetch(
          `/api/business/staff/availability?staffId=${encodeURIComponent(
            createStaffId,
          )}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(
            fromLocalValue(end),
          )}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );

        const data = await res.json();

        if (!cancelled) setCreateAvailability(data);
      } catch (error) {
        console.error("Availability check error:", error);
        if (!cancelled) setCreateAvailability(null);
      } finally {
        if (!cancelled) setAvailabilityChecking(false);
      }
    };

    check();

    return () => {
      cancelled = true;
    };
  }, [createStaffId, createForm.scheduledAt, staffList]);
}
