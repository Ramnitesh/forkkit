"use client";

import { useMemo, useEffect } from "react";
import { markResourceLinkUsed, readResourceLink } from "@/lib/storefront/resource-link";

/* Loading resources and staff, and changing the room/table selection. */
export function useBookingResources({
  resources,
  roomAvailability,
  roomsFilter,
  config,
  requestedRoomId,
  requestedRoomIds,
  applyResourceSelection,
  requestedRoomQuantities,
  setShowAllRooms,
  requestedRoomIdsKey,
  requestedCheckIn,
  today,
  setDate,
  requestedCheckOut,
  setCheckOut,
  requestedGuests,
  setGuests,
  slug,
  setResources,
  showStaffPreference,
  setStaffList,
  setSelectedStaffId,
  resourceAvailability,
  selectedResourceQuantities,
}) {
  /*
   * The Rooms value that arrived from the hotel search is a filter, not a
   * second quantity control. Only room types that can satisfy that many
   * units are offered; the per-room steppers remain the only room count on
   * this page.
   */
  const visibleStayResources = useMemo(
    () =>
      resources.filter((resource) => {
        const info = roomAvailability[resource.id];
        const available =
          info && typeof info.remaining === "number"
            ? info.remaining
            : Math.max(1, Number(resource.stockQty || 1) || 1);

        return available >= roomsFilter;
      }),
    [resources, roomAvailability, roomsFilter],
  );

  /* Select the table or room from a scanned `?resource=` link, once. */
  useEffect(() => {
    if (requestedRoomId || resources.length === 0) return;

    const link = readResourceLink(slug);
    if (!link || link.booking || !resources.some((resource) => resource.id === link.id)) return;

    applyResourceSelection({ [link.id]: 1 });
    setShowAllRooms(false);
    markResourceLinkUsed(slug, "booking");
  }, [applyResourceSelection, requestedRoomId, resources, setShowAllRooms, slug]);

  /*
   * Preselect the rooms a storefront card linked to (`?resourceId=`).
   * Also re-syncs when the same page is navigated to with a new search, so a
   * second room card does not keep the first card's selection.
   */
  useEffect(() => {
    if (!config.stay || !requestedRoomId || resources.length === 0) return;

    const linked = requestedRoomIds.filter((id) =>
      resources.some((resource) => resource.id === id),
    );

    if (linked.length === 0) return;

    applyResourceSelection(
      Object.fromEntries(
        linked.map((id) => [id, requestedRoomQuantities[id] || 1]),
      ),
    );
    setShowAllRooms(false);
  }, [
    applyResourceSelection,
    config.stay,
    requestedRoomId,
    requestedRoomIdsKey,
    requestedRoomQuantities,
    resources,
  ]);

  /*
   * Apply the hotel search filters when they arrive as query params. The
   * initial state already handles the first render; this covers a client-side
   * navigation from another room card on the same booking route.
   */
  useEffect(() => {
    if (!config.stay) return;

    if (requestedCheckIn && requestedCheckIn >= today) {
      setDate(requestedCheckIn);
    }

    if (
      requestedCheckOut &&
      (!requestedCheckIn || requestedCheckOut > requestedCheckIn)
    ) {
      setCheckOut(requestedCheckOut);
    }

    if (requestedGuests) setGuests(String(requestedGuests));
  }, [
    config.stay,
    requestedCheckIn,
    requestedCheckOut,
    requestedGuests,
    today,
  ]);

  /*
   * Load bookable resources for this store (empty when the business
   * has none - the picker simply doesn't render).
   */
  useEffect(() => {
    if (!slug) return;

    let cancelled = false;

    fetch(`/api/tenant/${encodeURIComponent(slug)}/resources`)
      .then((r) => (r.ok ? r.json() : { resources: [] }))
      .then((result) => {
        if (!cancelled) {
          setResources(result?.resources || []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResources([]);
        }
      });
    /*
     * Staff for the "choose your expert" picker. No request at all while the
     * Team & Staff switch is off, so a hidden picker cannot leak staff names.
     */
    if (showStaffPreference) {
      fetch(`/api/tenant/${encodeURIComponent(slug)}/staff`)
        .then((r) => (r.ok ? r.json() : { staff: [] }))
        .then((result) => {
          if (!cancelled) {
            setStaffList(result?.staff || []);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setStaffList([]);
          }
        });
    } else {
      setStaffList([]);
      setSelectedStaffId("");
    }

    return () => {
      cancelled = true;
    };
  }, [slug, showStaffPreference]);

  /*
   * How many units of one resource the guest may claim. Live availability
   * wins over the advertised stock so two guests cannot both pick the last
   * room; stock is the fallback before availability returns.
   */
  function maxResourceUnits(id) {
    const resource = resources.find((item) => item.id === id);
    const info = config.stay ? roomAvailability[id] : resourceAvailability[id];

    const stock = Math.max(
      1,
      Number(resource?.stockQty ?? info?.stockQty ?? 1) || 1,
    );

    if (!info || typeof info.remaining !== "number") return stock;

    return Math.max(0, Math.min(stock, info.remaining));
  }

  function setStayRoomQuantity(id, quantity) {
    const next = { ...selectedResourceQuantities };
    const capped = Math.min(
      Math.max(0, Math.trunc(Number(quantity) || 0)),
      maxResourceUnits(id),
    );

    if (capped < 1) {
      delete next[id];
    } else {
      next[id] = capped;
    }

    applyResourceSelection(next);
  }

  function toggleStayRoom(id) {
    setStayRoomQuantity(id, selectedResourceQuantities[id] ? 0 : 1);
  }

  function bumpResourceQuantity(id, direction) {
    setStayRoomQuantity(id, (selectedResourceQuantities[id] || 1) + direction);
  }

  return {
    visibleStayResources,
    maxResourceUnits,
    toggleStayRoom,
    bumpResourceQuantity,
  };
}
