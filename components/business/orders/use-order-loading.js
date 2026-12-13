"use client";

import { useEffect, useCallback } from "react";

/* Loading the list and keeping it fresh. */
export function useOrderLoading({
  debounceTimer,
  loadSequence,
  setLoading,
  setRefreshing,
  listParams,
  setOrders,
  setTotal,
  setTotalPages,
  setScopeTotal,
  setTypeCounts,
  setServerStages,
  setTenantTemplate,
  setTenantInfo,
  setTenantSlug,
  setServerAccess,
  setTeamsEnabled,
  hasLoadedOnce,
  loading,
  refreshing,
  searchInput,
  searchTerm,
  page,
  totalPages,
  applyFilters,
}) {
  // ============================================================
  // LOAD ORDERS
  // ============================================================

  // Clean up debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, []);

  const loadOrders = useCallback(
    async (showLoader = true) => {
      const requestId = loadSequence.current + 1;
      loadSequence.current = requestId;

      try {
        if (showLoader) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }

        const token = localStorage.getItem("indocia-token");

        const res = await fetch(`/api/business/orders?${listParams}`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await res.json();

        if (requestId !== loadSequence.current) return;

        if (!res.ok) {
          throw new Error(data.error || "Unable to load records");
        }

        const sortedOrders = (data.orders || []).slice().sort((a, b) => {
          const ta = new Date(a.createdAt || a.scheduledAt || 0).getTime();
          const tb = new Date(b.createdAt || b.scheduledAt || 0).getTime();
          return tb - ta;
        });
        const nextScopeTotal =
          data.scopeTotal ??
          (data.stageCounts
            ? Object.values(data.stageCounts).reduce(
                (sum, count) => sum + Number(count || 0),
                0,
              )
            : data.total);

        setOrders(sortedOrders);
        setTotal(Number(data.total || 0));
        setTotalPages(Math.max(Number(data.totalPages) || 1, 1));
        setScopeTotal(Number(nextScopeTotal || 0));
        setTypeCounts({
          order: Number(data.typeCounts?.order || 0),
          booking: Number(data.typeCounts?.booking || 0),
        });
        setServerStages(data.stages || null);
        setTenantTemplate(data.tenant?.template || null);
        setTenantInfo(data.tenant || null);
        setTenantSlug(data.tenant?.slug || null);
        setServerAccess(data.access || null);

        if (typeof data.teamsEnabled === "boolean") {
          setTeamsEnabled(data.teamsEnabled);
        }

        hasLoadedOnce.current = true;
      } catch (error) {
        if (requestId === loadSequence.current) {
          console.error("Orders loading error:", error);
        }
      } finally {
        if (requestId === loadSequence.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [listParams],
  );

  useEffect(() => {
    loadOrders(!hasLoadedOnce.current);
  }, [loadOrders]);

  /*
   * Live auto-refresh: the tab line promises it, so the list delivers it -
   * a silent reload every 10 seconds. Silent means no full-screen loader,
   * and there are no fetches while the tab is hidden. The
   * request-id guard inside loadOrders already drops stale responses, so
   * a slow poll can never race a filter change.
   */
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (loading || refreshing) return;

      // Don't interrupt an unfinished search.
      if (searchInput !== searchTerm) return;

      loadOrders(false);
    }, 10000);

    return () => window.clearInterval(timer);
  }, [loadOrders, loading, refreshing, searchInput, searchTerm]);

  /*
   * A filter change can leave the user on a page number that no longer
   * exists (e.g. was on page 9, now 2 pages of results). Nudge back to the
   * last real page rather than showing an empty list.
   */
  useEffect(() => {
    if (loading) return;

    if (page > totalPages) {
      applyFilters({ page: totalPages > 1 ? String(totalPages) : undefined });
    }
  }, [loading, page, totalPages, applyFilters]);

  return { loadOrders };
}
