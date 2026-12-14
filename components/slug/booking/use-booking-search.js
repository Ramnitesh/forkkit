"use client";

import { useMemo } from "react";
import { parseStayDate } from "./date-utils";
import { parsePositiveInt, parseResourceQuantities } from "./resource-utils";

/* What a room card or search put in the URL. */
export function useBookingSearch({ searchParams }) {
  const serviceId = searchParams.get("serviceId");

  /*
   * Hotel search values travel in the URL from the room cards. They are the
   * authoritative starting point for a stay: a guest who searched for two
   * rooms for four guests must not land on a form that silently resets to one
   * room for two.
   */
  const requestedCheckIn = parseStayDate(searchParams.get("checkIn"));

  const requestedCheckOut = parseStayDate(searchParams.get("checkOut"));

  const requestedGuests = parsePositiveInt(searchParams.get("guests"));

  const requestedRooms = parsePositiveInt(
    searchParams.get("rooms") || searchParams.get("roomsCount"),
  );

  /*
   * How many rooms the hotel search asked for. This only filters the room
   * list; the booking form does not render a second room-count control.
   */
  const roomsFilter = requestedRooms || 1;

  const requestedRoomIds = [
    ...new Set(
      [
        searchParams.get("resourceId"),
        ...(searchParams.get("resourceIds") || "").split(","),
      ]
        .map((value) => String(value || "").trim())
        .filter(Boolean),
    ),
  ];

  const requestedRoomIdsKey = requestedRoomIds.join(",");

  const requestedRoomQuantities = useMemo(
    () =>
      parseResourceQuantities(
        searchParams.get("resourceQuantities"),
        requestedRoomIds,
        parsePositiveInt(
          searchParams.get("quantity") || searchParams.get("resourceQuantity"),
        ) || 1,
      ),
    [requestedRoomIdsKey, searchParams],
  );

  /*
   * Room types advertised on the storefront arrive as `?room=` (a resource
   * id), so "Reserve" on a room card lands here with that room selected.
   */
  const requestedRoomId =
    searchParams.get("resourceId") ||
    searchParams.get("room") ||
    requestedRoomIds[0] ||
    "";

  return {
    serviceId,
    requestedCheckIn,
    requestedCheckOut,
    requestedGuests,
    roomsFilter,
    requestedRoomIds,
    requestedRoomIdsKey,
    requestedRoomQuantities,
    requestedRoomId,
  };
}
