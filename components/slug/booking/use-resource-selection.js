"use client";

import { useState, useCallback, useMemo } from "react";
import { normalizeQuantityMap } from "./resource-utils";
import { nightsBetween } from "./date-utils";

/* Tables/rooms and staff: what exists and what the customer picked. */
export function useResourceSelection({ requestedRoomId, requestedRoomQuantities, config, date, checkOut }) {
  /*
   * Bookable resources (tables/rooms/beds). Loaded once; the customer
   * optionally picks one - availability then scopes to that single
   * resource, and the effect below clears a chosen time the new pick
   * just closed.
   *
   * Stays can select several rooms. `selectedResourceIds` is the full list;
   * `selectedResourceId` stays the first/primary one for every legacy reader.
   */
  const [resources, setResources] = useState([]);

  const [selectedResourceId, setSelectedResourceId] = useState(
    () => requestedRoomId || "",
  );

  const [selectedResourceIds, setSelectedResourceIds] = useState(() =>
    requestedRoomId ? [requestedRoomId] : [],
  );

  /*
   * Units claimed per resource. One resource row can represent several
   * identical rooms/tables/chairs through `stockQty`, so ids alone are not
   * enough to price or reserve the booking correctly.
   */
  const [selectedResourceQuantities, setSelectedResourceQuantities] = useState(
    () => ({ ...requestedRoomQuantities }),
  );

  const applyResourceSelection = useCallback((selection) => {
    const next = normalizeQuantityMap(selection);

    setSelectedResourceQuantities(next);

    const ids = Object.keys(next);

    setSelectedResourceIds(ids);
    setSelectedResourceId(ids[0] || "");

    return ids;
  }, []);

  /*
   * Arriving from a room card shows only the rooms the guest already picked,
   * with an explicit "Add another room" action rather than a wall of rooms.
   */
  const [showAllRooms, setShowAllRooms] = useState(() => !requestedRoomId);

  const resourceNoun = resources[0]?.type === "table" ? "table" : "space";

  /*
   * One price line for the whole stay: every selected room, for every night.
   * The API re-derives the same total from the resource ids and dates, so this
   * is only what the guest sees in the payment summary.
   */
  const stayNights = config.stay ? nightsBetween(date, checkOut) : 0;

  const stayRooms = useMemo(
    () =>
      selectedResourceIds
        .map((id) => {
          const resource = resources.find((item) => item.id === id);

          return resource
            ? { ...resource, quantity: selectedResourceQuantities[id] || 1 }
            : null;
        })
        .filter(Boolean),
    [resources, selectedResourceIds, selectedResourceQuantities],
  );

  const selectedResourceUnits = selectedResourceIds.reduce(
    (sum, id) => sum + (selectedResourceQuantities[id] || 1),
    0,
  );

  const stayTotal = stayRooms.reduce(
    (sum, room) =>
      sum +
      Math.max(0, Number(room.price || 0) || 0) *
        Math.max(1, stayNights) *
        room.quantity,
    0,
  );

  /*
   * Staff preference: the customer can request a specific team member
   * when the business has staff. Optional - "Any" keeps the old flow.
   */
  const [staffList, setStaffList] = useState([]);

  const [selectedStaffId, setSelectedStaffId] = useState("");

  return {
    resources,
    setResources,
    selectedResourceId,
    selectedResourceIds,
    selectedResourceQuantities,
    applyResourceSelection,
    showAllRooms,
    setShowAllRooms,
    resourceNoun,
    stayNights,
    stayRooms,
    selectedResourceUnits,
    stayTotal,
    staffList,
    setStaffList,
    selectedStaffId,
    setSelectedStaffId,
  };
}
