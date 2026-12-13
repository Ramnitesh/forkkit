"use client";

import { useState } from "react";

/* Staff, resources and the open resource's bookings. */
export function useTeamState() {
  // ============================================================
  // STAFF / CUSTOMER PICKER / HISTORY (phase upgrades)
  // ============================================================

  // Current logged-in user (role gates staff assignment).
  const [me, setMe] = useState(null);

  /*
   * The Teams & Staff feature. Assignment controls only make sense while it
   * is active; the server also only scopes a staff user's records while it
   * is on. Populated from /business/me, with the orders list payload as a
   * fallback so the controls are not gated on a second request.
   */
  const [teamsEnabled, setTeamsEnabled] = useState(false);

  // Whether the Resources feature is enabled for this tenant.
  const [resourcesEnabled, setResourcesEnabled] = useState(false);

  // Whether the Resources feature is enabled for this tenant.
  // Active staff list ({ id, name }) for assignment dropdowns.
  const [staffList, setStaffList] = useState([]);

  // Whether the Resources feature is enabled for this tenant.
  // Bookable resources (tables, rooms, beds…) for the booking dropdown.
  const [resourceList, setResourceList] = useState([]);

  // Virtual directory entry for bookings that have no resource link.
  const [unmappedResource, setUnmappedResource] = useState(null);

  // Resource-first view: the resource whose bookings are open, and the
  // bookings fetched for it. Kept separate from `resourceList` because the
  // inline detail panel loads the full history on demand while the cards
  // only carry today's/total counts.
  const [selectedResource, setSelectedResource] = useState(null);

  const [resourceBookings, setResourceBookings] = useState([]);

  const [resourceBookingsOpen, setResourceBookingsOpen] = useState(false);

  const [resourceBookingsLoading, setResourceBookingsLoading] = useState(false);

  const [resourceBookingView, setResourceBookingView] = useState("all");

  return {
    me,
    setMe,
    teamsEnabled,
    setTeamsEnabled,
    resourcesEnabled,
    setResourcesEnabled,
    staffList,
    setStaffList,
    resourceList,
    setResourceList,
    unmappedResource,
    setUnmappedResource,
    selectedResource,
    setSelectedResource,
    resourceBookings,
    setResourceBookings,
    resourceBookingsOpen,
    setResourceBookingsOpen,
    resourceBookingsLoading,
    setResourceBookingsLoading,
    resourceBookingView,
    setResourceBookingView,
  };
}
