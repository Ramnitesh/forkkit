"use client";

import { useCallback, useEffect } from "react";
import { resolveDatePreset } from "./date-range";
import { stageForLegacyKey } from "./stage-theme";

/* Changing filters, which all live in the URL. */
export function useFilterActions({
  searchParams,
  router,
  applyFiltersRef,
  typeFilter,
  setServerStages,
  defaultStage,
  serverStages,
  setDateCustomMode,
}) {
  /**
   * Writes the filter set back to the URL. `replace: true` keeps each
   * keystroke from filling the history stack; any *explicit* navigation
   * (preset click, page change) passes replace: false so back still works.
   */
  const applyFilters = useCallback(
    (next, { replace: shouldReplace = true } = {}) => {
      const params = new URLSearchParams(searchParams.toString());

      // Changing what you're looking at always returns to the first page.
      if (next.page === undefined) params.delete("page");

      Object.entries(next).forEach(([key, value]) => {
        if (value === undefined || value === null || value === "") {
          params.delete(key);
        } else {
          params.set(key, value);
        }
      });

      const query = params.toString();

      router[shouldReplace ? "replace" : "push"](
        query ? `/business/orders?${query}` : "/business/orders",
        { scroll: false },
      );
    },
    [router, searchParams],
  );

  useEffect(() => {
    applyFiltersRef.current = applyFilters;
  }, [applyFilters]);

  const setDatePreset = useCallback(
    (key) => {
      const range = resolveDatePreset(key);

      if (!range) return;

      // "All time" clears the window, so it must be recorded as an explicit
      // `range=all` - dropping from/to would let the default put today back.
      if (!range.from && !range.to) {
        applyFilters(
          { range: "all", from: undefined, to: undefined, page: undefined },
          { replace: false },
        );

        return;
      }

      applyFilters(
        {
          range: undefined,
          from: range.from,
          to: range.to,
          page: undefined,
        },
        { replace: false },
      );
    },
    [applyFilters],
  );

  const setDateRange = useCallback(
    (from, to) => {
      applyFilters(
        { range: undefined, from, to, page: undefined },
        { replace: false },
      );
    },
    [applyFilters],
  );

  const setPaymentFilter = useCallback(
    (value) => {
      // "All payments" clears the param rather than sending a value, so the
      // URL stays clean - `pay` absent means unfiltered.
      applyFilters(
        { pay: value === "all" ? undefined : value, page: undefined },
        { replace: false },
      );
    },
    [applyFilters],
  );

  const setTypeFilter = useCallback(
    (value) => {
      if (value === typeFilter) {
        applyFilters({ type: value, page: undefined }, { replace: false });
        return;
      }

      /*
       * The two record kinds have different workflows, so the current stage
       * key and cached stage tabs belong to the old kind. Clearing both lets
       * the next response pick the first step of the new kind instead of
       * keeping a stage that may not exist (or means something else) there.
       */
      setServerStages(null);

      applyFilters(
        { type: value, stage: undefined, page: undefined },
        { replace: false },
      );
    },
    [applyFilters, typeFilter],
  );

  const setActiveStage = useCallback(
    (value) => {
      // The first visible step is the default and does not need a URL param.
      applyFilters(
        {
          stage: value === defaultStage ? undefined : value,
          page: undefined,
        },
        { replace: false },
      );
    },
    [applyFilters, defaultStage],
  );

  /*
   * A saved link can point at a step this tenant has since hidden, renamed
   * away, or expressed in the old stage1..stage4 vocabulary. Rewrite it to
   * the modern key so a refresh does not keep sending the stale value.
   */
  useEffect(() => {
    if (!serverStages?.length) return;

    const requested = searchParams.get("stage");

    if (!requested || serverStages.some((stage) => stage.key === requested)) {
      return;
    }

    const mapped = stageForLegacyKey(requested, serverStages);

    applyFilters(
      { stage: !mapped || mapped === defaultStage ? undefined : mapped },
      { replace: true },
    );
  }, [serverStages, searchParams, applyFilters, defaultStage]);

  const setPage = useCallback(
    (value) => {
      applyFilters(
        { page: value === 1 ? undefined : String(value) },
        { replace: false },
      );
    },
    [applyFilters],
  );

  const setPageSize = useCallback(
    (value) =>
      applyFilters(
        { limit: value === 10 ? undefined : String(value), page: undefined },
        { replace: false },
      ),
    [applyFilters],
  );

  const clearFilters = useCallback(() => {
    // Reset to the page's real defaults: all time, all payments, first stage.
    // Leaving any of these behind made "Clear" only partly clear the view.
    setDateCustomMode(false);
    applyFilters(
      {
        range: undefined,
        from: undefined,
        to: undefined,
        status: undefined,
        search: undefined,
        pay: undefined,
        stage: undefined,
        page: undefined,
      },
      { replace: false },
    );
  }, [applyFilters]);

  return {
    applyFilters,
    setDatePreset,
    setDateRange,
    setPaymentFilter,
    setTypeFilter,
    setActiveStage,
    setPage,
    setPageSize,
    clearFilters,
  };
}
