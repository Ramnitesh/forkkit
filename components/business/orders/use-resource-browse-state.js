"use client";

import { useState, useRef } from "react";
import { getDateKey } from "./format";

/* The resource directory and calendar. */
export function useResourceBrowseState() {
  /*
   * Per-resource detail panel tabs. "bookings" renders the grouped list
   * with the All / Upcoming / Past filter; "calendar" renders this
   * resource's own month grid with a selected-day breakdown - the same
   * two views the old site-wide tabs offered, now scoped to one resource
   * because bookings are owned by resources.
   */
  const [resourceDetailTab, setResourceDetailTab] = useState("bookings");

  const [resourceCalendarMonth, setResourceCalendarMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );

  const [resourceCalendarDate, setResourceCalendarDate] = useState(() =>
    getDateKey(new Date()),
  );

  const [resourceQuery, setResourceQuery] = useState("");

  const [resourceFloorFilter, setResourceFloorFilter] = useState("all");

  const [resourceTypeFilter, setResourceTypeFilter] = useState("all");

  const [resourceStatusFilter, setResourceStatusFilter] = useState("all");

  const [resourceSort, setResourceSort] = useState("name");

  const resourceDetailRef = useRef(null);

  // Live occupancy clock for the resource cards ("Reserved now", "Open").
  const [resourceNow, setResourceNow] = useState(() => new Date());

  return {
    resourceDetailTab,
    setResourceDetailTab,
    resourceCalendarMonth,
    setResourceCalendarMonth,
    resourceCalendarDate,
    setResourceCalendarDate,
    resourceQuery,
    setResourceQuery,
    resourceFloorFilter,
    setResourceFloorFilter,
    resourceTypeFilter,
    setResourceTypeFilter,
    resourceStatusFilter,
    setResourceStatusFilter,
    resourceSort,
    setResourceSort,
    resourceDetailRef,
    resourceNow,
    setResourceNow,
  };
}
