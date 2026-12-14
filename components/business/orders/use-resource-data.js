"use client";

import { useCallback, useEffect } from "react";

/* The resource list and its clock. */
export function useResourceData({
  setResourceList,
  setUnmappedResource,
  typeFilter,
  setResourceNow,
  resourceBookingsOpen,
  resourceDetailRef,
  selectedResource,
}) {
  // Bookable resources for the Table / spot dropdown (bookings) and the
  // Resources tab. Re-read when the tab changes so occupancy and counts
  // include bookings saved from POS during this session.
  const loadResources = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const res = await fetch("/api/business/resources", {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();

      setResourceList(
        res.ok && Array.isArray(data.resources) ? data.resources : [],
      );
      setUnmappedResource(res.ok && data.unmapped ? data.unmapped : null);
    } catch {
      setResourceList([]);
      setUnmappedResource(null);
    }
  }, []);

  useEffect(() => {
    if (typeFilter === "resource") {
      setResourceNow(new Date());
    }

    loadResources();
  }, [typeFilter, loadResources]);

  useEffect(() => {
    const timer = setInterval(() => setResourceNow(new Date()), 30_000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!resourceBookingsOpen) return;

    const timer = setTimeout(() => {
      resourceDetailRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 80);

    return () => clearTimeout(timer);
  }, [resourceBookingsOpen, selectedResource?.id]);

  return { loadResources };
}
