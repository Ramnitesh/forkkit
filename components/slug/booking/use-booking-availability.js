"use client";

import { useState, useEffect } from "react";

export function useBookingAvailability({ slug, date, config, selectedResourceId, checkOut }) {
  const [bookedSlots, setBookedSlots] = useState([]);

  /*
   * "HH:MM" -> { booked, capacity, remaining, available }. A tenant with
   * N tables keeps every slot open until all N are taken, so the UI needs
   * the count ("2 tables left"), not just a taken/free flag.
   */
  const [slotAvailability, setSlotAvailability] = useState({});

  /*
   * Per-resource unit counts for the selected date, keyed by resource id:
   * `{ [id]: { stockQty, booked, remaining, available } }`. Used to cap the
   * quantity steppers without letting a guest reserve more units than exist.
   */
  const [resourceAvailability, setResourceAvailability] = useState({});

  const [availabilityLoading, setAvailabilityLoading] = useState(false);

  /*
   * Stay availability, keyed by resource id:
   * `{ [resourceId]: { stockQty, booked, remaining, available } }`.
   * Populated only in stay mode (hotel/guest house).
   */
  const [roomAvailability, setRoomAvailability] = useState({});

  useEffect(() => {
    if (!slug || !date || config.stay) return;

    let cancelled = false;

    async function loadAvailability() {
      setAvailabilityLoading(true);

      try {
        const response = await fetch(
          `/api/booking/availability?tenantSlug=${encodeURIComponent(
            slug,
          )}&date=${encodeURIComponent(date)}${
            selectedResourceId
              ? `&resourceId=${encodeURIComponent(selectedResourceId)}`
              : ""
          }`,
          {
            method: "GET",
            cache: "no-store",
          },
        );

        const text = await response.text();

        let result = {};

        if (text) {
          try {
            result = JSON.parse(text);
          } catch (parseError) {
            console.error("Availability API returned invalid JSON:", text);

            throw new Error(
              `Availability API returned invalid response (${response.status})`,
            );
          }
        }

        if (!response.ok) {
          throw new Error(
            result?.error ||
              result?.message ||
              `Unable to load availability (${response.status})`,
          );
        }

        if (!cancelled) {
          setBookedSlots(result?.bookedSlots || []);

          setSlotAvailability(result?.slotAvailability || {});

          setResourceAvailability(result?.resourceAvailability || {});
        }
      } catch (error) {
        console.error("Availability loading error:", error);

        if (!cancelled) {
          setBookedSlots([]);

          setSlotAvailability({});

          setResourceAvailability({});
        }
      } finally {
        if (!cancelled) {
          setAvailabilityLoading(false);
        }
      }
    }

    loadAvailability();

    return () => {
      cancelled = true;
    };
  }, [slug, date, selectedResourceId]);

  /*
   * Stay availability (hotel/guest house). Re-queries when the dates
   * change, returning the remaining count per room type across the whole
   * [check-in, check-out) range.
   */
  useEffect(() => {
    if (!slug || !config.stay || !date || !checkOut) return;

    if (checkOut <= date) {
      setRoomAvailability({});
      return;
    }

    let cancelled = false;

    async function loadStayAvailability() {
      setAvailabilityLoading(true);

      try {
        const response = await fetch(
          `/api/booking/availability?tenantSlug=${encodeURIComponent(
            slug,
          )}&checkIn=${encodeURIComponent(date)}&checkOut=${encodeURIComponent(
            checkOut,
          )}`,
          { cache: "no-store" },
        );

        const result = await response.json().catch(() => ({}));

        if (!cancelled && response.ok && result?.mode === "stay") {
          const map = {};

          for (const room of result.rooms || []) {
            map[room.id] = {
              stockQty: room.stockQty,
              booked: room.booked,
              remaining: room.remaining,
              available: room.available,
            };
          }

          setRoomAvailability(map);
        }
      } catch (error) {
        console.error("Stay availability loading error:", error);

        if (!cancelled) setRoomAvailability({});
      } finally {
        if (!cancelled) setAvailabilityLoading(false);
      }
    }

    loadStayAvailability();

    return () => {
      cancelled = true;
    };
  }, [slug, config.stay, date, checkOut]);

  return {
    bookedSlots,
    slotAvailability,
    resourceAvailability,
    availabilityLoading,
    roomAvailability,
  };
}
