"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { flushSync } from "react-dom";

/* Filtering one resource's bookings, and keeping the active stage in view. */
export function useResourceViewState({ filtersOpen, setFiltersOpen }) {
  /*
   * Workflow-step filter inside the resource detail panel. Null shows
   * every booking; a stage key (pending, confirmed, …) narrows the
   * panel's list exactly the way the top tabs' step cards do.
   */
  const [resourceStageFilter, setResourceStageFilter] = useState(null);

  /*
   * The resource panel reuses the main listing's filter vocabulary, applied
   * client-side to the bookings already loaded for the open resource:
   * date-window preset + custom range, paid/unpaid, and the same search
   * (record id / customer name / phone). Each filter resets the panel's
   * own pager, which is client-side because the dataset is small.
   */
  const [resourceSearch, setResourceSearch] = useState("");

  const [resourcePay, setResourcePay] = useState("all");

  const [resourceDateRange, setResourceDateRange] = useState(null);

  const [resourceFiltersOpen, setResourceFiltersOpen] = useState(false);

  const [resourceBookingFiltersOpen, setResourceBookingFiltersOpen] =
    useState(false);

  const [resourceDateCustomMode, setResourceDateCustomMode] = useState(false);

  const [resourceRangeDraft, setResourceRangeDraft] = useState({
    from: undefined,
    to: undefined,
  });

  const [resourcePage, setResourcePage] = useState(1);

  const [resourcePageSize, setResourcePageSize] = useState(25);

  const stageStripRef = useRef(null);

  const activeStageRef = useRef(null);

  const resourceStageStripRef = useRef(null);

  const activeResourceStageRef = useRef(null);

  /*
   * When the workflow has more steps than fit, keep the selected card on
   * screen without moving the page vertically. This runs after every render
   * so it also works when stages arrive after the first paint, and on resize.
   */
  const centerActiveStageRefs = useCallback(() => {
    if (typeof window === "undefined") return;

    const centerActive = (strip, node) => {
      if (!strip || !node || strip.scrollWidth <= strip.clientWidth) return;

      const stripRect = strip.getBoundingClientRect();
      const nodeRect = node.getBoundingClientRect();
      const fullyVisible =
        nodeRect.left >= stripRect.left - 1 &&
        nodeRect.right <= stripRect.right + 1;

      if (fullyVisible) return;

      const target =
        strip.scrollLeft +
        (nodeRect.left - stripRect.left) -
        (strip.clientWidth - nodeRect.width) / 2;
      const max = strip.scrollWidth - strip.clientWidth;

      strip.scrollTo({
        left: Math.min(Math.max(0, target), max),
        behavior: "smooth",
      });
    };

    centerActive(stageStripRef.current, activeStageRef.current);
    centerActive(resourceStageStripRef.current, activeResourceStageRef.current);
  }, []);

  useEffect(() => {
    centerActiveStageRefs();
  });

  useEffect(() => {
    window.addEventListener("resize", centerActiveStageRefs);

    return () => window.removeEventListener("resize", centerActiveStageRefs);
  }, [centerActiveStageRefs]);

  useEffect(() => {
    if (!filtersOpen && !resourceFiltersOpen && !resourceBookingFiltersOpen) {
      return undefined;
    }

    /*
     * Wheel, touchmove and scroll are all continuous events to React, so a
     * plain setState can sit in the scheduler for a frame or two while the
     * page is being scrolled - the sheet then floats over the list and only
     * disappears once the gesture settles. flushSync unmounts it on the same
     * event, which is what "close on scroll" has to look like.
     */
    const closeOpenFilters = () => {
      flushSync(() => {
        setFiltersOpen(false);
        setResourceFiltersOpen(false);
        setResourceBookingFiltersOpen(false);
      });
    };

    // A gesture that starts inside one of the portalled panels is the panel's
    // own scrolling (or a select list opened from it) - the page is not moving
    // and closing here would make the filter unusable on small screens.
    const isInsidePanel = (target) =>
      target instanceof Element &&
      Boolean(target.closest("[data-radix-popper-content-wrapper]"));

    const closeUnlessInsidePanel = (event) => {
      if (isInsidePanel(event.target)) {
        return;
      }

      closeOpenFilters();
    };

    // Window capture sees every scroll in the document, whether the page or an
    // inner container moved, without waiting for a scroll-end event.
    window.addEventListener("scroll", closeUnlessInsidePanel, true);
    window.addEventListener("wheel", closeUnlessInsidePanel, {
      passive: true,
      capture: true,
    });
    window.addEventListener("touchmove", closeUnlessInsidePanel, {
      passive: true,
      capture: true,
    });
    document.addEventListener("pointerdown", closeUnlessInsidePanel, true);

    return () => {
      window.removeEventListener("scroll", closeUnlessInsidePanel, true);
      window.removeEventListener("wheel", closeUnlessInsidePanel, true);
      window.removeEventListener("touchmove", closeUnlessInsidePanel, true);
      document.removeEventListener("pointerdown", closeUnlessInsidePanel, true);
    };
  }, [filtersOpen, resourceFiltersOpen, resourceBookingFiltersOpen]);

  return {
    resourceStageFilter,
    setResourceStageFilter,
    resourceSearch,
    setResourceSearch,
    resourcePay,
    setResourcePay,
    resourceDateRange,
    setResourceDateRange,
    resourceFiltersOpen,
    setResourceFiltersOpen,
    resourceBookingFiltersOpen,
    setResourceBookingFiltersOpen,
    resourceDateCustomMode,
    setResourceDateCustomMode,
    resourceRangeDraft,
    setResourceRangeDraft,
    resourcePage,
    setResourcePage,
    resourcePageSize,
    setResourcePageSize,
    stageStripRef,
    activeStageRef,
    resourceStageStripRef,
    activeResourceStageRef,
  };
}
